# App 3 — SAML 2.0 SP-initiated SSO
**URL:** http://localhost:3003 | **Client:** `http://localhost:3003/saml` | **Files:** `app3-saml/server.ts` + `*.html`

## Pages
- `index.html` — flow visualiser + login button
- `profile.html` — SAML assertion attributes (calls `/saml/userinfo`)
- `setup.html` — setup instructions

## Why Node.js (not nginx)
SAML uses XML assertions via browser form POST — requires a real backend to parse XML and validate signatures.

## Architecture
Browser → `GET /saml/login` → Express generates AuthnRequest → redirect to Keycloak → user logs in → Keycloak POSTs SAMLResponse to `/saml/acs` → Express validates XML signature, stores user in session → redirect `/?saml=success` → browser fetches `/saml/userinfo` → display

## Backend (server.ts — Deno)
Routes:
| Method | Path | Purpose |
|---|---|---|
| GET | `/` | index.html |
| GET | `/profile` | profile.html |
| GET | `/setup` | setup.html |
| GET | `/saml/login` | generate AuthnRequest, redirect to KC |
| POST | `/saml/acs` | receive+validate SAMLResponse, set session |
| GET | `/saml/userinfo` | return session user as JSON |
| GET | `/saml/logout` | clear session |

SP keypair: generated at startup via `selfsigned` npm package (fresh each restart — fine for POC).

IdP cert: fetched at startup from `GET http://keycloak:8080/realms/enterprise-demo/protocol/saml/descriptor` (retries 10× with 5s delay).

Session data after ACS:
```js
req.session.user = { nameID: "alice@demo.local", attributes: { email, firstName, lastName, groups } }
```

## Keycloak Client Config
- Client ID: `http://localhost:3003/saml` (entity ID must match exactly — no trailing slash difference)
- Protocol: SAML, Name ID format: email
- Valid redirect URI: `http://localhost:3003/*`
- ACS endpoint: `http://localhost:3003/saml/acs` (set in Fine Grain SAML endpoint config → ACS POST Binding URL)
- Client signature required: OFF | Server signature: ON

**Required mappers:**
| Name | Type | Attribute |
|---|---|---|
| email | User Property | email |
| firstName | User Property | firstName |
| lastName | User Property | lastName |
| groups | Group list | groups (full path ON, single attribute OFF) |

## Common Issues
| Issue | Fix |
|---|---|
| Container crash on startup | KC not ready yet; retries exhausted. Start KC first or increase retries |
| Invalid signature | KC restarted with new signing key; `podman-compose restart app3-saml` to re-fetch cert |
| No SAMLResponse in body | KC POST binding URL not pointing to `/saml/acs` — check Fine Grain config |
| Session not persisting | MemoryStore resets on restart; ensure browser sends cookie on `/saml/userinfo` |
| entity_id mismatch | Client ID in KC must exactly equal `http://localhost:3003/saml` |
