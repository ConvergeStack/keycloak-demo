# App 3 — SAML 2.0 SP-initiated SSO

**URL:** http://localhost:3003
**Files:** `app3-saml/Dockerfile`, `app3-saml/package.json`, `app3-saml/server.js`, `app3-saml/index.html`
**Keycloak client:** `http://localhost:3003/saml` (SAML protocol)

---

## What It Demonstrates

SAML 2.0 Service Provider-initiated Single Sign-On using HTTP-POST binding.
Unlike OIDC, SAML uses XML-based assertions delivered via browser form POST, which
requires a real backend to parse — this is why App 3 uses Node.js/Express instead of
plain nginx like the other apps.

---

## Architecture

```
Browser          Express (App 3)          Keycloak (IdP)
  |                    |                       |
  | GET /saml/login    |                       |
  |------------------>  |                       |
  |                    | create_login_request   |
  |                    |----------------------->|
  |<-- 302 redirect to /realms/.../saml        |
  |                                            |
  |  User logs in at Keycloak                  |
  |                                            |
  |<-- HTML form auto-POST to /saml/acs -------|
  |  (SAMLResponse in POST body)               |
  |                                            |
  | POST /saml/acs     |                       |
  |------------------>  |                       |
  |                    | post_assert → validate |
  |                    | XML signature + decrypt|
  |                    | → extract attributes   |
  |                    | → set session cookie   |
  |<-- 302 to /?saml=success                   |
  |                                            |
  | GET /saml/userinfo |                       |
  |------------------>  |                       |
  |<-- { nameID, attrs }                       |
```

---

## Backend: server.js

### Dependencies
```json
"express": "^4.18.2"
"express-session": "^1.17.3"
"body-parser": "^1.20.2"
"saml2-js": "^4.0.2"
"axios": "^1.6.0"
"xml2js": "^0.6.2"
"selfsigned": "^2.4.1"
```

### SP Keypair Generation
```js
const selfsigned = require('selfsigned');
const attrs = [{ name: 'commonName', value: 'localhost' }];
const pems = selfsigned.generate(attrs, { days: 365, keySize: 2048 });
// pems.private = SP private key (PEM)
// pems.cert    = SP certificate (PEM)
```
The keypair is generated fresh each time the container starts. This is fine for a POC —
in production you'd use a persistent key stored in a secret/volume.

### IdP Certificate Fetching
On startup, the server fetches Keycloak's SAML metadata to extract the signing certificate:
```js
GET http://keycloak:8080/realms/enterprise-demo/protocol/saml/descriptor
```
The response is XML. The `<ds:X509Certificate>` value is extracted and formatted as PEM.
The server retries this up to 10 times with 5-second delays (Keycloak may not be ready immediately).

### Routes
| Method | Path | Purpose |
|---|---|---|
| GET | `/` | Serve `index.html` |
| GET | `/saml/login` | Generate SAML AuthnRequest, redirect to Keycloak |
| POST | `/saml/acs` | Assertion Consumer Service — receive and validate SAMLResponse |
| GET | `/saml/userinfo` | Return session user attributes as JSON |
| GET | `/saml/logout` | Clear session, return `{ ok: true }` |

### Session Storage
`express-session` with in-memory store (MemoryStore). After ACS validates the assertion,
user attributes are stored in `req.session.user`:
```js
{
  nameID: "alice@demo.local",
  attributes: {
    email: ["alice@demo.local"],
    firstName: ["Alice"],
    lastName: ["Admin"],
    groups: ["/admins"]
  }
}
```

---

## Keycloak Client Requirements

- Client ID: `http://localhost:3003/saml` (the SP entity ID must match this exactly)
- Protocol: `SAML`
- Name ID format: `email`
- Valid redirect URI: `http://localhost:3003/*`
- ACS endpoint: `http://localhost:3003/saml/acs`
- Client signature required: OFF (SP does not sign requests in this POC)
- Server signature: ON (Keycloak signs assertions)

### Required SAML mappers:
| Mapper name | Type | Attribute name |
|---|---|---|
| `email` | User Property (email) | `email` |
| `firstName` | User Property (firstName) | `firstName` |
| `lastName` | User Property (lastName) | `lastName` |
| `groups` | Group list | `groups` |

---

## Frontend: index.html

Alpine.js SPA that:
- Shows a "Login via SAML" button → sets `window.location.href = '/saml/login'`
- On page load, checks for `?saml=success` in URL
- If present, fetches `/saml/userinfo` and displays:
  - NameID (email)
  - First name, last name
  - Group memberships as badges
  - Raw assertion attributes in a formatted JSON block
- Logout button → `fetch('/saml/logout')` then clears the URL param

---

## Common Issues

**`Connection refused` on startup (Keycloak not ready)**
The server retries fetching the IdP descriptor 10 times. If Keycloak is still starting,
the Node container may log "Retrying... (attempt X/10)". If all 10 fail, the container
crashes. Fix: ensure Keycloak is fully started before App 3 starts, or increase retries.

**`Invalid signature` on SAMLResponse**
The IdP certificate fetched at startup doesn't match the one Keycloak is currently using.
This can happen if Keycloak was restarted with a new signing key. Restart App 3 to re-fetch:
```bash
podman-compose restart app3-saml
```

**`No SAMLResponse in body`**
The ACS route receives an empty POST. This usually means Keycloak's POST binding URL is
not pointing to `http://localhost:3003/saml/acs`. Check the client's Fine Grain SAML
endpoint configuration in Keycloak.

**Session not persisting between requests**
`express-session` uses MemoryStore which resets on container restart. The cookie must
be sent back on `/saml/userinfo`. Ensure the browser isn't blocking cookies on localhost.

**`entity_id mismatch`**
The `entity_id` in the SP config (`http://localhost:3003/saml`) must exactly match the
Client ID registered in Keycloak. Any trailing slash difference will cause rejection.
