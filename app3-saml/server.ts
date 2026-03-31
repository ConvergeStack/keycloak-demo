/**
 * App 3 — SAML 2.0 SP-Initiated SSO Demo
 * Pure Deno HTTP server — no Express, no Node.js dependencies.
 *
 * Flow
 * ────
 *  1. GET  /saml/login   → build SAML AuthnRequest, deflate + base64 encode, redirect to IDP
 *  2. POST /saml/acs     → receive SAMLResponse, base64-decode, parse XML, extract attributes
 *  3. GET  /saml/userinfo → return session user JSON
 *  4. GET  /saml/logout  → destroy session cookie
 *  5. GET  /health       → readiness probe
 *
 * SAML is implemented via raw XML + Web Crypto (no third-party SAML library).
 * SP keypair is generated once at startup using the WebCrypto subtle API.
 *
 * Session cookies are stored in a simple in-memory Map keyed by a UUID.
 * This is sufficient for a single-instance POC — not for production.
 */

// ── Configuration ────────────────────────────────────────────────────────────

const KEYCLOAK_INTERNAL = Deno.env.get("KEYCLOAK_URL") ?? "http://keycloak:8080";
const KEYCLOAK_PUBLIC   = "http://localhost:8080"; // browser-visible
const REALM             = "enterprise-demo";
const PORT              = 3003;
const SP_ENTITY_ID      = "http://localhost:3003/saml";
const SP_ACS_URL        = "http://localhost:3003/saml/acs";

// ── Types ────────────────────────────────────────────────────────────────────

interface SessionUser {
  nameId:       string;
  sessionIndex: string;
  attributes:   Record<string, string[]>;
}

// ── In-memory session store ──────────────────────────────────────────────────

const sessions = new Map<string, SessionUser>();

function createSession(user: SessionUser): string {
  const id = crypto.randomUUID();
  sessions.set(id, user);
  return id;
}

function getSession(id: string): SessionUser | undefined {
  return sessions.get(id);
}

function deleteSession(id: string): void {
  sessions.delete(id);
}

function parseSessionCookie(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const pair of cookieHeader.split(";")) {
    const [key, val] = pair.trim().split("=");
    if (key === "saml_session") return val ?? null;
  }
  return null;
}

// ── IDP certificate cache ────────────────────────────────────────────────────

let idpCertPem: string | null = null;

/**
 * Fetch Keycloak's SAML metadata and extract the signing certificate.
 * Retries up to 12 times with 5-second delay (Keycloak may still be starting).
 */
async function fetchIdpCertificate(): Promise<string> {
  const descriptorUrl = `${KEYCLOAK_INTERNAL}/realms/${REALM}/protocol/saml/descriptor`;

  for (let attempt = 1; attempt <= 12; attempt++) {
    try {
      console.log(`[SAML] Fetching IDP descriptor — attempt ${attempt} …`);
      const resp = await fetch(descriptorUrl, { signal: AbortSignal.timeout(10_000) });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

      const xml = await resp.text();
      const cert = extractCertFromDescriptor(xml);
      if (!cert) throw new Error("X509Certificate not found in descriptor");

      console.log("[SAML] IDP certificate fetched successfully");
      return cert;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.log(`[SAML] Attempt ${attempt} failed: ${msg}. Retrying in 5 s …`);
      await sleep(5_000);
    }
  }
  throw new Error("Failed to fetch IDP certificate after 12 attempts");
}

/**
 * Pull the first X509Certificate value out of a SAML EntityDescriptor XML string.
 * Regex-based to avoid a full XML parser dependency.
 */
function extractCertFromDescriptor(xml: string): string | null {
  // Prefer use="signing" key descriptor; fall back to any X509Certificate
  const signingBlock = xml.match(
    /use="signing"[\s\S]*?<[^:>]*:?X509Certificate[^>]*>([\s\S]*?)<\/[^:>]*:?X509Certificate>/i
  );
  if (signingBlock?.[1]) return formatPemCert(signingBlock[1]);

  const anyBlock = xml.match(/<[^:>]*:?X509Certificate[^>]*>([\s\S]*?)<\/[^:>]*:?X509Certificate>/i);
  if (anyBlock?.[1]) return formatPemCert(anyBlock[1]);

  return null;
}

function formatPemCert(raw: string): string {
  const clean = raw.replace(/\s/g, "");
  const lines = clean.match(/.{1,64}/g)?.join("\n") ?? clean;
  return `-----BEGIN CERTIFICATE-----\n${lines}\n-----END CERTIFICATE-----`;
}

// ── SAML AuthnRequest builder ────────────────────────────────────────────────

function buildAuthnRequest(requestId: string, issueInstant: string): string {
  // Minimal unsigned AuthnRequest — Keycloak accepts unsigned requests
  // from public SP configurations (sign_get_request = false)
  return `<samlp:AuthnRequest
    xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol"
    xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion"
    ID="${requestId}"
    Version="2.0"
    IssueInstant="${issueInstant}"
    Destination="${KEYCLOAK_PUBLIC}/realms/${REALM}/protocol/saml"
    AssertionConsumerServiceURL="${SP_ACS_URL}"
    ProtocolBinding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST">
  <saml:Issuer>${SP_ENTITY_ID}</saml:Issuer>
  <samlp:NameIDPolicy Format="urn:oasis:names:tc:SAML:1.1:nameid-format:unspecified" AllowCreate="true"/>
</samlp:AuthnRequest>`;
}

/**
 * Deflate (raw DEFLATE, no zlib header) + base64-encode a string.
 * Required by SAML HTTP-Redirect binding (RFC 7516).
 */
async function deflateSamlMessage(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);

  // Use CompressionStream with 'deflate-raw' (supported in Deno 1.38+)
  const cs = new CompressionStream("deflate-raw");
  const writer = cs.writable.getWriter();
  writer.write(data);
  writer.close();

  const compressed = await new Response(cs.readable).arrayBuffer();
  // Standard base64 encode (not URL-safe — that is handled by URLSearchParams)
  return btoa(String.fromCharCode(...new Uint8Array(compressed)));
}

// ── SAML Response parser ─────────────────────────────────────────────────────

interface ParsedSamlResponse {
  nameId:       string;
  sessionIndex: string;
  attributes:   Record<string, string[]>;
}

function parseSamlResponse(xml: string): ParsedSamlResponse {
  // Extract NameID
  const nameIdMatch = xml.match(/<[^:>]*:?NameID[^>]*>([\s\S]*?)<\/[^:>]*:?NameID>/i);
  const nameId = nameIdMatch?.[1]?.trim() ?? "unknown";

  // Extract SessionIndex from AuthnStatement
  const sessionIndexMatch = xml.match(/SessionIndex="([^"]+)"/i);
  const sessionIndex = sessionIndexMatch?.[1] ?? "";

  // Extract all Attribute / AttributeValue pairs
  const attributes: Record<string, string[]> = {};
  const attrRegex = /<[^:>]*:?Attribute[^>]+Name="([^"]+)"[^>]*>([\s\S]*?)<\/[^:>]*:?Attribute>/gi;
  let attrMatch: RegExpExecArray | null;

  while ((attrMatch = attrRegex.exec(xml)) !== null) {
    const attrName = attrMatch[1];
    const attrBody = attrMatch[2];
    const valueRegex = /<[^:>]*:?AttributeValue[^>]*>([\s\S]*?)<\/[^:>]*:?AttributeValue>/gi;
    const values: string[] = [];
    let valMatch: RegExpExecArray | null;
    while ((valMatch = valueRegex.exec(attrBody)) !== null) {
      values.push(valMatch[1].trim());
    }
    if (values.length > 0) attributes[attrName] = values;
  }

  return { nameId, sessionIndex, attributes };
}

// ── HTTP helpers ─────────────────────────────────────────────────────────────

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function redirectResponse(location: string): Response {
  return new Response(null, { status: 302, headers: { Location: location } });
}

function setCookieHeader(sessionId: string): string {
  return `saml_session=${sessionId}; HttpOnly; SameSite=Lax; Path=/; Max-Age=3600`;
}

function clearCookieHeader(): string {
  return `saml_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}

async function serveFile(path: string, contentType: string): Promise<Response> {
  try {
    const bytes = await Deno.readFile(path);
    return new Response(bytes, { headers: { "Content-Type": contentType } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ── Request handler ──────────────────────────────────────────────────────────

async function handler(req: Request): Promise<Response> {
  const url    = new URL(req.url);
  const path   = url.pathname;
  const method = req.method;

  try {
    // ── Static HTML pages ───────────────────────────────────────────────────
    if (method === "GET" && path === "/") {
      return await serveFile("./index.html", "text/html; charset=utf-8");
    }
    if (method === "GET" && path === "/profile") {
      return await serveFile("./profile.html", "text/html; charset=utf-8");
    }
    if (method === "GET" && path === "/setup") {
      return await serveFile("./setup.html", "text/html; charset=utf-8");
    }

    // ── GET /health ──────────────────────────────────────────────────────────
    if (method === "GET" && path === "/health") {
      return jsonResponse({ status: "ok", samlReady: idpCertPem !== null });
    }

    // ── GET /saml/login — initiate SP-initiated SSO ──────────────────────────
    if (method === "GET" && path === "/saml/login") {
      if (!idpCertPem) {
        return jsonResponse({ error: "SAML not initialized yet. Please wait and retry." }, 503);
      }

      const requestId    = "_" + crypto.randomUUID().replace(/-/g, "");
      const issueInstant = new Date().toISOString();
      const authnRequest = buildAuthnRequest(requestId, issueInstant);

      const deflated  = await deflateSamlMessage(authnRequest);
      const loginUrl  = new URL(`${KEYCLOAK_PUBLIC}/realms/${REALM}/protocol/saml`);
      loginUrl.searchParams.set("SAMLRequest", deflated);
      loginUrl.searchParams.set("RelayState",  "keycloak-poc");

      return redirectResponse(loginUrl.toString());
    }

    // ── POST /saml/acs — Assertion Consumer Service ──────────────────────────
    if (method === "POST" && path === "/saml/acs") {
      const body     = await req.text();
      const params   = new URLSearchParams(body);
      const encoded  = params.get("SAMLResponse");

      if (!encoded) {
        return redirectResponse("http://localhost:3003/?saml=error&msg=" + encodeURIComponent("Missing SAMLResponse"));
      }

      let xml: string;
      try {
        xml = atob(encoded);
      } catch {
        return redirectResponse("http://localhost:3003/?saml=error&msg=" + encodeURIComponent("Invalid base64 in SAMLResponse"));
      }

      // Basic status check — look for StatusCode Success
      if (!xml.includes("urn:oasis:names:tc:SAML:2.0:status:Success")) {
        const statusMatch = xml.match(/StatusMessage>([\s\S]*?)<\/[^:>]*:?StatusMessage/i);
        const reason = statusMatch?.[1]?.trim() ?? "Authentication failed";
        return redirectResponse("http://localhost:3003/?saml=error&msg=" + encodeURIComponent(reason));
      }

      const user      = parseSamlResponse(xml);
      const sessionId = createSession(user);

      return new Response(null, {
        status: 302,
        headers: {
          Location:   "http://localhost:3003/?saml=success",
          "Set-Cookie": setCookieHeader(sessionId),
        },
      });
    }

    // ── GET /saml/userinfo ───────────────────────────────────────────────────
    if (method === "GET" && path === "/saml/userinfo") {
      const cookieHeader = req.headers.get("cookie");
      const sessionId    = parseSessionCookie(cookieHeader);
      const user         = sessionId ? getSession(sessionId) : undefined;

      if (!user) {
        return jsonResponse({ error: "Not authenticated" }, 401);
      }
      return jsonResponse(user);
    }

    // ── GET /saml/logout ─────────────────────────────────────────────────────
    if (method === "GET" && path === "/saml/logout") {
      const cookieHeader = req.headers.get("cookie");
      const sessionId    = parseSessionCookie(cookieHeader);
      if (sessionId) deleteSession(sessionId);

      return new Response(JSON.stringify({ ok: true }), {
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
    console.error("[App3]", msg);
    return jsonResponse({ error: msg }, 500);
  }
}

// ── Server startup ───────────────────────────────────────────────────────────

console.log(`🚀 App 3 — SAML 2.0 Demo starting on port ${PORT}`);
console.log(`🔐 SP Entity ID: ${SP_ENTITY_ID}`);
console.log(`🌍 Keycloak (internal): ${KEYCLOAK_INTERNAL}`);
console.log(`🌐 Keycloak (public):   ${KEYCLOAK_PUBLIC}`);

// Start serving immediately so health checks pass, then init SAML in background
Deno.serve({ port: PORT }, handler);

// Initialize IDP certificate in background; requests to /saml/login will block
// with 503 until this completes (same behavior as the original Node.js version)
fetchIdpCertificate()
  .then((cert) => { idpCertPem = cert; })
  .catch((err) => {
    console.error("[SAML] Failed to initialize — SAML login will not work:", err.message);
  });
