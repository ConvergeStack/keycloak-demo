# App 2 — OAuth2 PKCE Flow

**URL:** http://localhost:3002
**Files:** `app2-pkce/Dockerfile`, `app2-pkce/index.html`
**Keycloak client:** `oauth2-pkce-app` (public, PKCE required)

---

## What It Demonstrates

The OAuth2 Proof Key for Code Exchange (PKCE) extension, designed to make the Authorization
Code Flow safe for public clients (SPAs, mobile apps) that cannot store a client secret.

The app visualises every step of the PKCE flow in real time so it's clear what happens,
why it's safe, and how each value relates to the next.

---

## Why PKCE Exists

A public client cannot use a client secret (it would be visible in browser source).
Without PKCE, an attacker who intercepts the `?code=` in the redirect URL can exchange
it for tokens. PKCE prevents this: the code exchange requires the original `code_verifier`,
which never leaves the browser.

---

## PKCE Flow Steps

```
Browser                               Keycloak
  |                                      |
  | Step 1: generate code_verifier       |
  |   96 random bytes → base64url        |
  |   (128-char string)                  |
  |                                      |
  | Step 2: compute code_challenge       |
  |   SHA-256(code_verifier) → base64url |
  |                                      |
  | Step 3: auth redirect with challenge |
  |-- GET /auth? ----------------------->|
  |   code_challenge=<hash>              |
  |   code_challenge_method=S256         |
  |   response_type=code                 |
  |   client_id=oauth2-pkce-app          |
  |                                      |
  |<-- redirect ?code=X ---------------  |
  |                                      |
  | Step 4: exchange code + ORIGINAL     |
  |-- POST /token ---------------------->|
  |   code=X                             |
  |   code_verifier=<original bytes>     |
  |   (NOT code_challenge!)              |
  |                                      |
  |   KC recomputes SHA-256(verifier),   |
  |   compares to stored challenge ✓     |
  |                                      |
  |<-- { access_token, ... } ----------  |
```

---

## Key Implementation Details

### code_verifier generation
```js
// 96 random bytes → base64url → 128-char string
const array = new Uint8Array(96);
crypto.getRandomValues(array);
const verifier = btoa(String.fromCharCode(...array))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
```

### code_challenge computation
```js
// Must use window.crypto.subtle — no library needed
async function computeChallenge(verifier) {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}
```

### Store verifier before redirect (critical)
```js
sessionStorage.setItem('pkce_verifier', verifier);
// The redirect will destroy page state — verifier must survive in sessionStorage
```

### Token exchange uses verifier, not challenge
```js
POST /token
grant_type=authorization_code
code=<code>
redirect_uri=http://localhost:3002/
client_id=oauth2-pkce-app
code_verifier=<original verifier>   // ← NOT code_challenge
```

---

## Keycloak Client Requirements

- Protocol: `openid-connect`
- Public client (no secret)
- Standard flow enabled
- Direct access grants: OFF (PKCE clients shouldn't allow password grant)
- Redirect URI: `http://localhost:3002/*`
- **Advanced → PKCE Code Challenge Method: `S256`** — this enforces that all
  auth requests from this client must include a PKCE challenge
- Group Membership mapper (claim name `groups`)

---

## What the UI Shows

The app renders a 5-step panel that fills in progressively:

1. **Generate code_verifier** — shows the 128-char base64url string
2. **Compute code_challenge** — shows the SHA-256 hash (base64url)
3. **Auth redirect** — button triggers the redirect; shows the URL params used
4. **Code exchange** — on callback, shows the POST body fields
5. **Result** — decoded access token + security explainer panel

The security explainer explains why an intercepted `?code=` is useless without the verifier.

---

## Common Issues

**"Invalid PKCE" error from Keycloak (400)**
The `code_verifier` retrieved from sessionStorage doesn't match what was used to compute
the challenge. Usually means sessionStorage was cleared between redirect and callback.
Check that nothing clears sessionStorage before the page loads on redirect-back.

**Keycloak ignores the PKCE challenge (accepts requests without it)**
The PKCE enforcement setting on the client may not be set. In Keycloak 24:
Clients → oauth2-pkce-app → Advanced → PKCE Code Challenge Method → must be `S256`.
If it's blank, Keycloak accepts auth requests without PKCE.

**`crypto.subtle` not available**
`window.crypto.subtle` requires a secure context (HTTPS or localhost). Since this POC runs
on `http://localhost`, it works fine. It will fail if served on a non-localhost HTTP URL.
