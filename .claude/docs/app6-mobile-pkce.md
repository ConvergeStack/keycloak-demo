# App 6 — Mobile Client PKCE Flow Demo

**URL:** http://localhost:3006
**Files:** `app6-mobile-pkce/Dockerfile`, `app6-mobile-pkce/server.ts`, `app6-mobile-pkce/index.html`
**Backend:** Deno server (token proxy + PKCE simulation)
**Frontend:** Interactive PKCE flow visualizer with Swagger-like request/response inspector

---

## Overview

App 6 demonstrates **OAuth2 PKCE** (Proof Key for Code Exchange) — the recommended authentication pattern for mobile and native applications. Unlike traditional OAuth2 authorization code flow, PKCE includes a dynamic "code verifier" and "code challenge" to prevent authorization code interception attacks.

**Why PKCE for mobile?**
- Code verifier never exposed (only challenge sent to auth server)
- Authorization code alone is useless without the verifier
- No client secret required (suitable for public/native apps)
- Protects against authorization code interception attacks
- Recommended by OAuth 2.0 security best practices (RFC 7636)

---

## Architecture

### Flow Diagram

```
Mobile App                                          Keycloak
   │
   ├─ 1. Generate Code Verifier (128 chars, random, URL-safe)
   │  └─ Compute Code Challenge (SHA-256 hash of verifier)
   │
   ├─ 2. Redirect to login with Code Challenge
   │     → GET /realms/{realm}/protocol/openid-connect/auth
   │        ?client_id=...&code_challenge=...&code_challenge_method=S256
   │
   └─ 3. User logs in (browser → Keycloak)
        ↓ Keycloak returns Authorization Code (cannot be used without verifier)
   │
   ├─ 4. Exchange Code + Verifier for Tokens (server-to-server)
   │     POST /realms/{realm}/protocol/openid-connect/token
   │     {
   │       grant_type: "authorization_code",
   │       code: "...",
   │       code_verifier: "...",  ← never exposed in browser history
   │       client_id: "..."
   │     }
   │
   └─ 5. Receive Access Token + Refresh Token
        ↓
        Can now call APIs with access token
```

### Code Challenge Methods

PKCE supports two methods for computing the challenge from the verifier:

| Method | Formula | Notes |
|--------|---------|-------|
| **S256** (recommended) | `BASE64URL(SHA256(verifier))` | Most secure, resistant to plaintext interception |
| **plain** | verifier itself | Less secure, only for clients that cannot do SHA256 |

App 6 uses **S256** exclusively.

---

## Demo UI Components

### Step 1: Generate Challenge
- Click "🔐 Generate Challenge"
- Deno server generates random 128-character URL-safe verifier
- Computes SHA-256 code challenge
- Displays: verifier, challenge, state (CSRF token)

### Step 2: Authorization URL
- Shows complete redirect URL to Keycloak
- User would normally click this or be redirected by mobile app
- For demo, manually paste an authorization code (from Keycloak redirect)

### Step 3: Exchange Code
- Paste authorization code received from Keycloak
- Click "💱 Exchange Code for Tokens"
- Deno exchanges code + verifier for access & refresh tokens
- Displays decoded JWT payloads (sub, preferred_username, roles, exp, etc.)

### Step 4: Tokens & Refresh
- View access token payload with claims
- Use "🔄 Refresh Access Token" to get new access token via refresh token
- Both tokens are decoded and displayed for inspection

---

## API Routes

All routes require a JSON request body and return JSON responses.

### POST /api/pkce/start
**Initiates PKCE flow — generates challenge and authorization URL.**

Request: `{}`

Response:
```json
{
  "verifier": "aBcD...xyz",
  "challenge": "xyzAB...DeF",
  "state": "uuid-v4",
  "authUrl": "http://localhost:8080/realms/enterprise-demo/...",
  "redirectUri": "http://localhost:3006/callback"
}
```

---

### POST /api/pkce/exchange
**Exchanges authorization code + verifier for tokens.**

Request:
```json
{
  "code": "authorization_code_from_keycloak",
  "verifier": "aBcD...xyz"
}
```

Response:
```json
{
  "accessToken": "eyJhbGc...",
  "refreshToken": "eyJhbGc...",
  "tokenType": "Bearer",
  "expiresIn": 300,
  "accessTokenPayload": { "sub": "...", "preferred_username": "..." },
  "refreshTokenPayload": { "sub": "...", "jti": "..." }
}
```

---

### POST /api/pkce/refresh
**Uses refresh token to get new access token.**

Request:
```json
{
  "refreshToken": "eyJhbGc..."
}
```

Response:
```json
{
  "accessToken": "eyJhbGc...",
  "refreshToken": "eyJhbGc...",
  "expiresIn": 300,
  "accessTokenPayload": { "sub": "...", "preferred_username": "..." }
}
```

---

### POST /api/decode-token
**Decodes a JWT token (no signature validation — for demo display only).**

Request:
```json
{
  "token": "eyJhbGc..."
}
```

Response:
```json
{
  "payload": { "sub": "...", "iss": "...", "exp": ... }
}
```

---

## Configuration

### Environment Variables

```bash
KEYCLOAK_URL=http://keycloak:8080  # Default: localhost:8080
```

### Keycloak Client Setup (enterprise-demo realm)

The client `oauth2-pkce-app` must be configured as:

- **Client ID:** `oauth2-pkce-app`
- **Protocol:** OIDC
- **Access Type:** Public (no client secret)
- **Standard Flow:** Enabled
- **PKCE Code Challenge:** Required (S256)
- **Valid Redirect URIs:** `http://localhost:3006/*`
- **Valid Post Logout Redirect URIs:** `http://localhost:3006/*`
- **Web Origins:** `*`

---

## Key Decisions

1. **Deno Backend:** Acts as a thin API proxy and displays request/response details for learning
2. **PKCE S256 Only:** No fallback to plaintext — enforces best practice
3. **Swagger-like UI:** Displays HTTP method, headers, request body, response status and body for transparency
4. **Client-side Token Storage:** Tokens saved to localStorage for session persistence (demo only — in production, use secure HttpOnly cookies)
5. **No Signature Validation:** JWT decoding is for display purposes; in production, always validate signatures server-side

---

## Security Notes

**For Demo Only:**
- Tokens are displayed in the UI (never do this in production)
- No signature validation (only decoding for display)
- Tokens stored in localStorage (use HttpOnly cookies in production)
- No CSRF protection on the refresh endpoint (add in production)

**Real Mobile App Implementation:**
- Store tokens in secure storage (Keychain on iOS, KeyStore on Android)
- Always validate JWT signatures server-side
- Use HTTPS only
- Implement proper error handling and user feedback
- Handle token expiry gracefully with refresh token rotation

---

## Testing

### Manual Flow

1. Start Keycloak and App 6
2. Click "🔐 Generate Challenge" to see PKCE values
3. Copy the authorization URL and open it in a new tab
4. Log in as: alice / Demo1234!
5. Keycloak redirects to callback with `?code=...`
6. Extract the code and paste it in the "Authorization Code" field
7. Click "💱 Exchange Code for Tokens"
8. See decoded access token with user info
9. Click "🔄 Refresh Access Token" to test token refresh

### What You'll See

- **Code Challenge:** SHA-256 hash of verifier (Base64URL encoded)
- **Authorization URL:** Full redirect with all parameters
- **Access Token Claims:**
  - `sub`: User ID
  - `preferred_username`: Login username
  - `email`: User email
  - `groups`: Array of group paths
  - `exp`: Token expiry timestamp
  - `iat`: Token issued-at timestamp
- **Refresh Token Claims:**
  - `sub`: User ID
  - `jti`: JWT ID (for revocation)
  - `exp`: Expiry (typically much longer than access token)

---

## Comparison with Other Flows

| Flow | Best For | Requires Secret | Secure for Mobile |
|------|----------|-----------------|-------------------|
| **Auth Code** | Web apps | Yes | No (vulnerable to interception) |
| **Auth Code + PKCE** | Mobile/Desktop | No | ✅ Yes |
| **Implicit** | SPAs | No | ❌ Deprecated (insecure) |
| **Resource Owner** | Trusted apps | Yes | ❌ Stores passwords |
| **Client Credentials** | Machine-to-machine | Yes | N/A (no user) |

---

## Troubleshooting

**"Token exchange failed"**
- Code may be invalid or expired (Keycloak codes expire quickly)
- Verifier must match the challenge sent during authorization
- Ensure you're using the same verifier that was generated in Step 1

**"Keycloak authentication failed"**
- Check `KEYCLOAK_URL` environment variable
- Ensure Keycloak is running and accessible
- Check Keycloak logs for errors

**"Session not found"**
- Session expired or backend restarted
- Click "↻ Reset" to start over

---

## Further Reading

- [RFC 7636 — OAuth 2.0 Proof Key for Code Exchange (PKCE)](https://tools.ietf.org/html/rfc7636)
- [Keycloak PKCE Documentation](https://www.keycloak.org/docs/latest/securing_apps/index.html#pkce-code-challenge)
- [Auth0 PKCE Guide](https://auth0.com/docs/get-started/authentication-and-authorization-flow/authorization-code-flow-with-proof-key-for-code-exchange-pkce)
