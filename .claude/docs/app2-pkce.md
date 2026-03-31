# App 2 — OAuth2 PKCE Flow
**URL:** http://localhost:3002 | **Client:** `oauth2-pkce-app` (public, PKCE enforced) | **Files:** `app2-pkce/webapp/*.html`

## Pages
- `index.html` — PKCE visualiser (5-step panel) + login
- `profile.html` — user info
- `tokens.html` — decoded tokens
- `setup.html` — setup instructions

## Why PKCE
Public clients can't keep secrets. PKCE prevents code interception: attacker with the `?code=` can't exchange it without the `code_verifier` that never left the browser.

## Flow
1. Generate `code_verifier` (96 random bytes → base64url, 128 chars)
2. Compute `code_challenge` = SHA-256(verifier) → base64url
3. Store verifier in sessionStorage (survives the redirect)
4. Auth redirect with `code_challenge=<hash>&code_challenge_method=S256`
5. Exchange: POST `/token` with `code_verifier=<original>` (NOT challenge)

## Key Code
```js
// Verifier
const array = new Uint8Array(96);
crypto.getRandomValues(array);
const verifier = btoa(String.fromCharCode(...array)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');

// Challenge
const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
const challenge = btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');

// Token exchange (uses verifier, not challenge)
POST /token: grant_type=authorization_code&code=X&redirect_uri=...&client_id=oauth2-pkce-app&code_verifier=<verifier>
```

## Keycloak Client Config
- Public, standard flow ON, direct access grants OFF
- Redirect URI `http://localhost:3002/*`, web origins `*`
- **Advanced → PKCE Code Challenge Method: `S256`** (enforces PKCE on all requests)
- Group Membership mapper (claim name `groups`)

## Common Issues
| Issue | Fix |
|---|---|
| Invalid PKCE (400) | sessionStorage cleared between redirect and callback |
| Keycloak accepts requests without PKCE | Advanced → PKCE Code Challenge Method must be `S256` (not blank) |
| `crypto.subtle` unavailable | Requires secure context; works on localhost, fails on non-localhost HTTP |
