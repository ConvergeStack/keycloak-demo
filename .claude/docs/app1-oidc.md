# App 1 — OIDC Authorization Code Flow
**URL:** http://localhost:3001 | **Client:** `oidc-web-app` (public) | **Files:** `app1-oidc/webapp/*.html`

## Pages
- `index.html` — login + flow visualiser
- `profile.html` — user info from token
- `tokens.html` — decoded ID/access/refresh tokens
- `setup.html` — setup instructions

## Flow
1. Login click → redirect to `/auth?response_type=code&client_id=oidc-web-app&redirect_uri=...&scope=openid profile email&state=<random>`
2. User authenticates at Keycloak → redirect back with `?code=X&state=Y`
3. Verify state matches `sessionStorage.oidc_state` (CSRF check)
4. `POST /realms/enterprise-demo/protocol/openid-connect/token` (form-encoded): `grant_type=authorization_code&code=X&redirect_uri=...&client_id=oidc-web-app`
5. Store tokens in sessionStorage

## Key Code Patterns
```js
// State (CSRF)
const state = crypto.getRandomValues(new Uint8Array(8)).reduce((s,b)=>s+b.toString(16).padStart(2,'0'),'');
sessionStorage.setItem('oidc_state', state);

// JWT decode (no library)
const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));

// Refresh
POST /token: grant_type=refresh_token&refresh_token=<token>&client_id=oidc-web-app

// Logout
POST /protocol/openid-connect/logout: id_token_hint=<id_token>&client_id=oidc-web-app
// then clear sessionStorage, redirect to /
```

## Keycloak Client Config
- Public, standard flow ON, redirect URI `http://localhost:3001/*`, web origins `*`
- **Required mapper:** Group Membership → claim name `groups`, full path ON, all token types ON

## Common Issues
| Issue | Fix |
|---|---|
| State mismatch | Second tab or hard refresh mid-flow; click Login again |
| Groups empty in token | Group Membership mapper missing on `oidc-web-app` client |
| 400 on token exchange | `redirect_uri` in POST must exactly match auth redirect and registered URI |
| CORS on token exchange | Set web origins `*` on client |
