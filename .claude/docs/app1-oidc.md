# App 1 — OIDC Authorization Code Flow

**URL:** http://localhost:3001
**Files:** `app1-oidc/Dockerfile`, `app1-oidc/index.html`
**Keycloak client:** `oidc-web-app` (public, no secret)

---

## What It Demonstrates

The OpenID Connect Authorization Code Flow — the most common SSO pattern for web apps.
Shows the full round-trip: login redirect → Keycloak auth → code exchange → token storage →
decoded token display → live expiry countdown → refresh → logout.

---

## Flow Steps

```
Browser                         Keycloak
  |                                |
  |-- 1. Click "Login" ----------->|
  |   redirect to /auth?           |
  |   response_type=code           |
  |   client_id=oidc-web-app       |
  |   redirect_uri=localhost:3001/ |
  |   scope=openid profile email   |
  |   state=<random>               |
  |                                |
  |<-- 2. User logs in, KC issues--|
  |   redirect to ?code=X&state=Y  |
  |                                |
  |-- 3. POST /token ------------->|
  |   grant_type=authorization_code|
  |   code=X                       |
  |   redirect_uri=...             |
  |   client_id=oidc-web-app       |
  |                                |
  |<-- 4. { access_token,          |
  |         id_token,              |
  |         refresh_token }        |
```

---

## Key Implementation Details

### State parameter (CSRF protection)
```js
// Generated on login click, stored before redirect
const state = Array.from(crypto.getRandomValues(new Uint8Array(8)))
  .map(b => b.toString(16).padStart(2, '0')).join('');
sessionStorage.setItem('oidc_state', state);

// Verified on callback
if (state !== sessionStorage.getItem('oidc_state')) {
  // Show CSRF error — do NOT exchange the code
}
```

### Token exchange (POST, form-encoded)
```js
POST http://localhost:8080/realms/enterprise-demo/protocol/openid-connect/token
Content-Type: application/x-www-form-urlencoded

grant_type=authorization_code&code=<code>&redirect_uri=http://localhost:3001/&client_id=oidc-web-app
```

### JWT decode (no library needed)
```js
function decodeJwt(token) {
  const payload = token.split('.')[1];
  return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
}
```

### Refresh token grant
```js
POST /token
grant_type=refresh_token&refresh_token=<token>&client_id=oidc-web-app
```

### Logout
```js
POST /protocol/openid-connect/logout
id_token_hint=<id_token>&client_id=oidc-web-app
// Then clear sessionStorage and redirect to /
```

---

## Keycloak Client Requirements

- Protocol: `openid-connect`
- Public client (no secret)
- Standard flow enabled
- Redirect URI: `http://localhost:3001/*`
- Web origins: `*`
- **Group Membership mapper** — claim name `groups`, full path ON, all token types ON

Without the group mapper, the `groups` array will be missing from the token.

---

## What the UI Shows After Login

- User info card: name, email, group badges, realm roles
- Side-by-side panels: decoded ID token JSON | decoded access token JSON
- Live expiry countdown (compares `exp` claim against `Date.now()/1000`)
- "Refresh Token" button — calls token endpoint, updates stored tokens
- "Logout" button — hits end_session, clears sessionStorage

---

## Common Issues

**"State mismatch" error on callback**
The `state` in the URL doesn't match sessionStorage. Usually caused by opening a second
tab mid-flow or the page being hard-refreshed. Just click "Login" again.

**Groups array empty in token**
The Group Membership mapper is missing or misconfigured on the `oidc-web-app` client.
Check: Clients → oidc-web-app → Mappers → groups mapper exists and "full path" is ON.

**Token exchange returns 400**
The `redirect_uri` in the POST body must exactly match what was sent in the auth redirect
and what is registered in the client's Valid Redirect URIs.

**CORS error on token exchange**
The `webOrigins` on the client must include `*` or `http://localhost:3001`.
Check Keycloak client settings → Access settings → Web Origins.
