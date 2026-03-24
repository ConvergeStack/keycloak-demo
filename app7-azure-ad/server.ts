/**
 * App 7 — Azure AD / Microsoft Entra ID Login Demo
 * Pure Deno HTTP server demonstrating OAuth2 authorization-code flow
 * with Microsoft Entra ID (Azure Active Directory) as the identity provider.
 *
 * HOW IT WORKS
 * ────────────
 * 1. User clicks "Sign in with Microsoft" on the UI
 * 2. POST /api/azure/start  → server returns the Microsoft authorization URL
 * 3. Browser redirects user to Microsoft login
 * 4. Microsoft redirects back to GET /callback?code=…&state=…
 * 5. Server exchanges code for tokens via POST to Microsoft token endpoint
 * 6. Server fetches /v2.0/userinfo (or decodes id_token) for profile
 * 7. User info stored in server-side session; browser gets a session cookie
 *
 * CONFIGURATION (environment variables)
 * ──────────────────────────────────────
 *   AZURE_CLIENT_ID       — Application (client) ID from Azure App Registration
 *   AZURE_CLIENT_SECRET   — Client secret from Azure App Registration
 *   AZURE_TENANT_ID       — Directory (tenant) ID  (or "common" for multi-tenant)
 *
 * KEYCLOAK IDENTITY BROKERING (optional)
 * ───────────────────────────────────────
 * For production use, Azure AD should be configured as an Identity Provider
 * inside Keycloak (Admin → Identity Providers → Microsoft). This app
 * demonstrates the direct Azure OIDC flow so you can see the raw tokens
 * without Keycloak in the middle.
 *
 * Routes
 * ──────
 *   GET  /                   → index.html
 *   POST /api/azure/start    → return Microsoft authorization URL
 *   GET  /callback           → exchange code for tokens, set session
 *   GET  /api/userinfo       → return session user profile
 *   GET  /api/logout         → clear session, return Microsoft logout URL
 *   GET  /health             → readiness probe
 */

// ── Configuration ────────────────────────────────────────────────────────────

const PORT             = 3007;
const REDIRECT_URI     = "http://localhost:3007/callback";
const AZURE_CLIENT_ID  = Deno.env.get("AZURE_CLIENT_ID")  ?? "";
const AZURE_CLIENT_SECRET = Deno.env.get("AZURE_CLIENT_SECRET") ?? "";
const AZURE_TENANT_ID  = Deno.env.get("AZURE_TENANT_ID")  ?? "common";

const AZURE_AUTHORITY  = `https://login.microsoftonline.com/${AZURE_TENANT_ID}`;
const TOKEN_ENDPOINT   = `${AZURE_AUTHORITY}/oauth2/v2.0/token`;
const AUTH_ENDPOINT    = `${AZURE_AUTHORITY}/oauth2/v2.0/authorize`;
const USERINFO_ENDPOINT = "https://graph.microsoft.com/oidc/userinfo";
const LOGOUT_ENDPOINT  = `${AZURE_AUTHORITY}/oauth2/v2.0/logout`;

// ── Types ────────────────────────────────────────────────────────────────────

interface SessionData {
  accessToken:  string;
  idToken:      string;
  refreshToken: string | null;
  expiresAt:    number;
  profile:      MicrosoftProfile;
  rawIdPayload: Record<string, unknown>;
}

interface MicrosoftProfile {
  sub:               string;
  name:              string | null;
  email:             string | null;
  preferredUsername: string | null;
  givenName:         string | null;
  familyName:        string | null;
  oid:               string | null;
  tid:               string | null;
  roles:             string[];
  groups:            string[];
}

// ── In-memory session store ──────────────────────────────────────────────────

const sessions  = new Map<string, SessionData>();
// PKCE state map: state → { verifier, nonce }
const pendingStates = new Map<string, { verifier: string; nonce: string }>();

function createSession(data: SessionData): string {
  const id = crypto.randomUUID();
  sessions.set(id, data);
  return id;
}

function getSession(id: string): SessionData | undefined {
  return sessions.get(id);
}

function deleteSession(id: string): void {
  sessions.delete(id);
}

function parseSessionCookie(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const pair of cookieHeader.split(";")) {
    const [key, val] = pair.trim().split("=");
    if (key === "az_session") return val ?? null;
  }
  return null;
}

// ── PKCE helpers ─────────────────────────────────────────────────────────────

function generateVerifier(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
  const arr = new Uint8Array(64);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => chars[b % chars.length]).join("");
}

async function generateChallenge(verifier: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return btoa(String.fromCharCode(...new Uint8Array(hash)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

// ── JWT payload decoder ──────────────────────────────────────────────────────

function decodeJwtPayload(token: string): Record<string, unknown> {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(part));
  } catch {
    return {};
  }
}

// ── Profile extraction from id_token claims ───────────────────────────────────

function buildProfile(claims: Record<string, unknown>): MicrosoftProfile {
  return {
    sub:               String(claims.sub ?? ""),
    name:              (claims.name as string) ?? null,
    email:             (claims.email as string) ?? (claims.upn as string) ?? null,
    preferredUsername: (claims.preferred_username as string) ?? null,
    givenName:         (claims.given_name as string) ?? null,
    familyName:        (claims.family_name as string) ?? null,
    oid:               (claims.oid as string) ?? null,
    tid:               (claims.tid as string) ?? null,
    roles:             (claims.roles as string[]) ?? [],
    groups:            (claims.groups as string[]) ?? [],
  };
}

// ── HTTP helpers ─────────────────────────────────────────────────────────────

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function redirectResponse(location: string, headers?: Record<string, string>): Response {
  return new Response(null, {
    status: 302,
    headers: { Location: location, ...headers },
  });
}

async function serveFile(path: string, contentType: string): Promise<Response> {
  try {
    const bytes = await Deno.readFile(path);
    return new Response(bytes, { headers: { "Content-Type": contentType } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}

function setCookieHeader(sessionId: string): string {
  return `az_session=${sessionId}; HttpOnly; SameSite=Lax; Path=/; Max-Age=3600`;
}

function clearCookieHeader(): string {
  return `az_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}

// ── Config validation ────────────────────────────────────────────────────────

function isConfigured(): boolean {
  return AZURE_CLIENT_ID !== "" && AZURE_CLIENT_SECRET !== "";
}

// ── Request handler ──────────────────────────────────────────────────────────

async function handler(req: Request): Promise<Response> {
  const url    = new URL(req.url);
  const path   = url.pathname;
  const method = req.method;

  try {
    // ── Static ──────────────────────────────────────────────────────────────
    if (method === "GET" && path === "/") {
      return await serveFile("./index.html", "text/html; charset=utf-8");
    }

    // ── Health ───────────────────────────────────────────────────────────────
    if (method === "GET" && path === "/health") {
      return jsonResponse({ status: "ok", configured: isConfigured() });
    }

    // ── POST /api/azure/start — build Microsoft authorization URL ─────────────
    if (method === "POST" && path === "/api/azure/start") {
      if (!isConfigured()) {
        return jsonResponse({
          error: "Azure AD not configured",
          hint: "Set AZURE_CLIENT_ID, AZURE_CLIENT_SECRET, and AZURE_TENANT_ID environment variables",
        }, 503);
      }

      const verifier   = generateVerifier();
      const challenge  = await generateChallenge(verifier);
      const state      = crypto.randomUUID();
      const nonce      = crypto.randomUUID();

      // Remember verifier + nonce for this state so we can validate the callback
      pendingStates.set(state, { verifier, nonce });

      const authUrl = new URL(AUTH_ENDPOINT);
      authUrl.searchParams.set("client_id",             AZURE_CLIENT_ID);
      authUrl.searchParams.set("response_type",         "code");
      authUrl.searchParams.set("redirect_uri",          REDIRECT_URI);
      authUrl.searchParams.set("scope",                 "openid profile email offline_access User.Read");
      authUrl.searchParams.set("state",                 state);
      authUrl.searchParams.set("nonce",                 nonce);
      authUrl.searchParams.set("code_challenge",        challenge);
      authUrl.searchParams.set("code_challenge_method", "S256");
      authUrl.searchParams.set("response_mode",         "query");

      return jsonResponse({ authUrl: authUrl.toString(), state });
    }

    // ── GET /callback — exchange code for tokens ──────────────────────────────
    if (method === "GET" && path === "/callback") {
      const code  = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      const error = url.searchParams.get("error");

      if (error) {
        const desc = url.searchParams.get("error_description") ?? error;
        return redirectResponse(`/?error=${encodeURIComponent(desc)}`);
      }

      if (!code || !state) {
        return redirectResponse("/?error=Missing+code+or+state");
      }

      const pending = pendingStates.get(state);
      if (!pending) {
        return redirectResponse("/?error=Invalid+or+expired+state");
      }
      pendingStates.delete(state);

      // Exchange authorization code for tokens
      const tokenParams = new URLSearchParams({
        grant_type:    "authorization_code",
        client_id:     AZURE_CLIENT_ID,
        client_secret: AZURE_CLIENT_SECRET,
        code,
        redirect_uri:  REDIRECT_URI,
        code_verifier: pending.verifier,
      });

      const tokenResp = await fetch(TOKEN_ENDPOINT, {
        method:  "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body:    tokenParams,
      });

      if (!tokenResp.ok) {
        const text = await tokenResp.text();
        console.error("[App7] Token exchange failed:", text);
        return redirectResponse(`/?error=${encodeURIComponent("Token exchange failed: " + text.slice(0, 200))}`);
      }

      const tokens = await tokenResp.json() as {
        access_token:  string;
        id_token:      string;
        refresh_token?: string;
        expires_in:    number;
        token_type:    string;
      };

      const idClaims  = decodeJwtPayload(tokens.id_token);
      const profile   = buildProfile(idClaims);
      const expiresAt = Date.now() + (tokens.expires_in * 1000);

      const sessionId = createSession({
        accessToken:  tokens.access_token,
        idToken:      tokens.id_token,
        refreshToken: tokens.refresh_token ?? null,
        expiresAt,
        profile,
        rawIdPayload: idClaims,
      });

      return new Response(null, {
        status: 302,
        headers: {
          Location:    "/?login=success",
          "Set-Cookie": setCookieHeader(sessionId),
        },
      });
    }

    // ── GET /api/userinfo ─────────────────────────────────────────────────────
    if (method === "GET" && path === "/api/userinfo") {
      const sessionId = parseSessionCookie(req.headers.get("cookie"));
      const session   = sessionId ? getSession(sessionId) : undefined;

      if (!session) {
        return jsonResponse({ error: "Not authenticated" }, 401);
      }

      return jsonResponse({
        profile:      session.profile,
        expiresAt:    session.expiresAt,
        expiresIn:    Math.max(0, Math.floor((session.expiresAt - Date.now()) / 1000)),
        rawIdPayload: session.rawIdPayload,
      });
    }

    // ── GET /api/logout ───────────────────────────────────────────────────────
    if (method === "GET" && path === "/api/logout") {
      const sessionId = parseSessionCookie(req.headers.get("cookie"));
      if (sessionId) deleteSession(sessionId);

      const msLogoutUrl = new URL(LOGOUT_ENDPOINT);
      msLogoutUrl.searchParams.set("post_logout_redirect_uri", "http://localhost:3007/");

      return new Response(JSON.stringify({
        ok: true,
        msLogoutUrl: msLogoutUrl.toString(),
      }), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Set-Cookie":   clearCookieHeader(),
        },
      });
    }

    return new Response("Not found", { status: 404 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[App7]", msg);
    return jsonResponse({ error: msg }, 500);
  }
}

// ── Server startup ───────────────────────────────────────────────────────────

console.log(`🚀 App 7 — Azure AD Login Demo starting on port ${PORT}`);
console.log(`🏢 Tenant: ${AZURE_TENANT_ID}`);
console.log(`🔑 Client: ${AZURE_CLIENT_ID || "(not configured — set AZURE_CLIENT_ID)"}`);
console.log(`🔗 Redirect URI: ${REDIRECT_URI}`);
if (!isConfigured()) {
  console.warn("[App7] WARNING: AZURE_CLIENT_ID or AZURE_CLIENT_SECRET not set.");
  console.warn("[App7] The app will start but login will return a 503 until configured.");
}

Deno.serve({ port: PORT }, handler);
