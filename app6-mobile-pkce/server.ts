/**
 * App 6 — Mobile Client PKCE Flow Demo
 * Deno HTTP server that demonstrates OAuth2 PKCE (Proof Key for Code Exchange)
 * flow for mobile and native applications.
 *
 * PKCE is the recommended auth pattern for mobile clients because:
 * - Code verifier never exposed in browser history
 * - Authorization code alone is useless without the verifier
 * - No client secret needed (suitable for public/native clients)
 *
 * Routes
 * ──────
 *   GET  /                    → index.html (interactive demo UI)
 *   POST /api/pkce/start      → initiate PKCE flow, return auth URL
 *   POST /api/pkce/exchange   → exchange code + verifier for tokens
 *   POST /api/pkce/refresh    → refresh access token using refresh token
 *   POST /api/decode-token    → decode and display JWT payload
 */

const KEYCLOAK_URL = Deno.env.get("KEYCLOAK_URL") ?? "http://keycloak:8080";
const REDIRECT_URI = "http://localhost:3006/callback";
const PORT = 3006;
const CLIENT_ID = "mobile-pkce-app";
const REALM = "enterprise-demo";

// ── Helpers ─────────────────────────────────────────────────────────────────

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function err(message: string, status = 400): Response {
  return json({ error: message }, status);
}

async function serveFile(path: string, contentType: string): Promise<Response> {
  try {
    const bytes = await Deno.readFile(path);
    return new Response(bytes, { headers: { "Content-Type": contentType } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}

/**
 * Generate a PKCE code challenge from a verifier.
 * Uses SHA-256 hash + base64url encoding (S256 method).
 */
async function generatePKCEChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const hash = await crypto.subtle.digest("SHA-256", data);
  const challenge = btoa(String.fromCharCode(...new Uint8Array(hash)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=/g, "");
  return challenge;
}

/**
 * Generate a random PKCE verifier (43-128 characters, URL-safe).
 */
function generatePKCEVerifier(): string {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
  let verifier = "";
  const array = new Uint8Array(128);
  crypto.getRandomValues(array);
  for (const byte of array) {
    verifier += chars[byte % chars.length];
  }
  return verifier;
}

/**
 * Decode a JWT payload (no signature validation — for demo display only).
 */
function decodeJwtPayload(token: string): Record<string, unknown> {
  const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(atob(part));
}

// ── Request handler ─────────────────────────────────────────────────────────

async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const { pathname: path } = url;
  const method = req.method;

  try {
    // ── Static ──────────────────────────────────────────────────────────────
    if (method === "GET" && path === "/") {
      return await serveFile("./index.html", "text/html; charset=utf-8");
    }

    // ── POST /api/pkce/start ────────────────────────────────────────────────
    // Step 1: Initiate PKCE flow — generate code verifier & challenge,
    // construct authorization URL
    if (method === "POST" && path === "/api/pkce/start") {
      const verifier = generatePKCEVerifier();
      const challenge = await generatePKCEChallenge(verifier);
      const state = crypto.randomUUID();

      // Use localhost:8080 for browser (user-facing), keycloak:8080 for server-to-server
      const kcUrlForBrowser = "http://localhost:8080";
      const authUrl = new URL(
        `${kcUrlForBrowser}/realms/${REALM}/protocol/openid-connect/auth`
      );
      authUrl.searchParams.set("client_id", CLIENT_ID);
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("redirect_uri", REDIRECT_URI);
      authUrl.searchParams.set("scope", "openid profile email");
      authUrl.searchParams.set("code_challenge_method", "S256");
      authUrl.searchParams.set("code_challenge", challenge);
      authUrl.searchParams.set("state", state);

      return json({
        verifier,
        challenge,
        state,
        authUrl: authUrl.toString(),
        redirectUri: REDIRECT_URI,
      });
    }

    // ── POST /api/pkce/exchange ────────────────────────────────────────────
    // Step 2: Exchange authorization code + verifier for tokens
    if (method === "POST" && path === "/api/pkce/exchange") {
      const body = await req.json() as {
        code?: string;
        verifier?: string;
      };

      if (!body.code || !body.verifier) {
        return err(
          "code and verifier are required"
        );
      }

      const params = new URLSearchParams({
        grant_type: "authorization_code",
        client_id: CLIENT_ID,
        code: body.code,
        redirect_uri: REDIRECT_URI,
        code_verifier: body.verifier,
      });

      const kcResp = await fetch(
        `${KEYCLOAK_URL}/realms/${REALM}/protocol/openid-connect/token`,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: params,
        }
      );

      if (!kcResp.ok) {
        const text = await kcResp.text();
        return err(`Token exchange failed: ${text}`, 401);
      }

      const data = await kcResp.json() as {
        access_token: string;
        refresh_token?: string;
        expires_in: number;
        token_type: string;
      };

      const accessTokenPayload = decodeJwtPayload(data.access_token);
      const refreshTokenPayload = data.refresh_token
        ? decodeJwtPayload(data.refresh_token)
        : null;

      return json({
        accessToken: data.access_token,
        refreshToken: data.refresh_token ?? null,
        tokenType: data.token_type,
        expiresIn: data.expires_in,
        accessTokenPayload,
        refreshTokenPayload,
      });
    }

    // ── POST /api/pkce/refresh ──────────────────────────────────────────────
    // Step 3: Refresh access token using refresh token
    if (method === "POST" && path === "/api/pkce/refresh") {
      const body = await req.json() as { refreshToken?: string };

      if (!body.refreshToken) {
        return err("refreshToken is required");
      }

      const params = new URLSearchParams({
        grant_type: "refresh_token",
        client_id: CLIENT_ID,
        refresh_token: body.refreshToken,
      });

      const kcResp = await fetch(
        `${KEYCLOAK_URL}/realms/${REALM}/protocol/openid-connect/token`,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: params,
        }
      );

      if (!kcResp.ok) {
        const text = await kcResp.text();
        return err(`Token refresh failed: ${text}`, 401);
      }

      const data = await kcResp.json() as {
        access_token: string;
        refresh_token?: string;
        expires_in: number;
      };

      const accessTokenPayload = decodeJwtPayload(data.access_token);

      return json({
        accessToken: data.access_token,
        refreshToken: data.refresh_token ?? null,
        expiresIn: data.expires_in,
        accessTokenPayload,
      });
    }

    // ── POST /api/decode-token ──────────────────────────────────────────────
    // Decode a JWT token for display (no signature validation)
    if (method === "POST" && path === "/api/decode-token") {
      const body = await req.json() as { token?: string };

      if (!body.token) {
        return err("token is required");
      }

      try {
        const payload = decodeJwtPayload(body.token);
        return json({ payload });
      } catch (e) {
        return err(`Failed to decode token: ${e.message}`);
      }
    }

    return new Response("Not found", { status: 404 });
  } catch (e) {
    return err(`Server error: ${e.message}`, 500);
  }
}

// ── Server startup ──────────────────────────────────────────────────────────

console.log(`🚀 App 6 — Mobile PKCE Demo starting on port ${PORT}`);
console.log(`📱 UI: http://localhost:${PORT}`);
console.log(`🔑 Client: ${CLIENT_ID}`);
console.log(`🌍 Keycloak: ${KEYCLOAK_URL}`);

Deno.serve({ port: PORT }, handler);
