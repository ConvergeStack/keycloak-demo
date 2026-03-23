# App 4 — Admin REST API CRUD Demo

**URL:** http://localhost:3004
**Files:** `app4-admin-api/Dockerfile`, `app4-admin-api/server.ts`, `app4-admin-api/index.html`, `app4-admin-api/style.css`
**Auth:** `admin-api` user in the **master** realm via `admin-cli` client

---

## Architecture: Deno Backend Token Proxy

App 4 runs a **Deno HTTP server** (`server.ts`) that acts as a secure token proxy.
The admin access token is **never sent to the browser** — it is stored in an in-memory
`Map<sessionId, { token, expiry }>` on the Deno process.

```
Browser  ──POST /api/login (username, password)──►  Deno server
Deno     ──POST /realms/master/.../token──────────►  Keycloak (server-to-server)
Keycloak ◄──────── access_token ─────────────────── (returned to Deno)
Deno     stores token in Map, returns sessionId (UUID) to browser
Browser  ──subsequent requests (X-Session-Id: <uuid>)──►  Deno
Deno     looks up token, proxies Admin API call to Keycloak, returns result
```

The Deno server also serves `index.html` and `style.css` as static files.
Both are volume-mounted for live editing (no container restart needed for UI changes).

> **Note:** `style.css` is still served by the Deno route but is no longer referenced
> by `index.html` — all CSS is now embedded directly in `index.html`'s `<style>` block.

---

## What It Demonstrates

Keycloak's Admin REST API — the same API the Admin UI uses internally. Demonstrates
server-side token acquisition, session management, then live CRUD operations against the
`enterprise-demo` realm: listing/creating/deleting users, browsing groups and members,
and a free-form raw API explorer.

---

## Authentication Pattern

The browser POSTs credentials to the Deno backend; Deno performs the **Resource Owner
Password Credentials** grant against the **master** realm and returns only a session UUID:

```
POST /api/login
Body: { username, password }
→ Deno calls: POST http://keycloak:8080/realms/master/protocol/openid-connect/token
              (using the internal container hostname, not localhost)
→ Returns: { sessionId: "uuid-v4", expiresIn: 60 }
```

Subsequent browser requests include `X-Session-Id: <uuid>` in headers. Deno maps the UUID
to the stored token and proxies the Admin API call server-to-server. No CORS configuration
on `admin-cli` is required since all Keycloak calls are made server-side.

---

## Admin API User Setup

The `admin-api` user must exist in the **master** realm (not enterprise-demo) with the
`admin` realm role of master assigned. See `.claude/docs/keycloak-setup.md` Step 6.

The KEYCLOAK_URL environment variable must be set to `http://keycloak:8080` (the container
service name) so Deno can reach Keycloak server-to-server. This is set in `podman-compose.yml`.

---

## Four Demo Panels

### Panel 1 — Token Acquisition
- Pre-filled username/password fields
- "Get Token" button → POST to master realm token endpoint
- Displays: decoded token payload, expiry countdown, token preview (truncated)
- Auto-triggers user and group list load on success

### Panel 2 — User Management
Base URL: `http://localhost:8080/admin/realms/enterprise-demo/users`

| Action | Method | Endpoint |
|---|---|---|
| List users | GET | `/users?max=100` |
| Create user | POST | `/users` |
| Set password | PUT | `/users/{id}/reset-password` |
| Delete user | DELETE | `/users/{id}` |

Create user flow (2 API calls):
1. POST `/users` with `{ username, email, firstName, lastName, enabled: true, emailVerified: true }`
2. Parse user ID from `Location` response header: `location.split('/').pop()`
3. PUT `/users/{id}/reset-password` with `{ type: "password", value: "...", temporary: false }`

### Panel 3 — Group Management
Base URL: `http://localhost:8080/admin/realms/enterprise-demo/groups`

| Action | Method | Endpoint |
|---|---|---|
| List groups | GET | `/groups` |
| List group members | GET | `/groups/{id}/members` |

Groups are returned as a tree. Sub-groups appear in the `subGroups` array of each group object.

### Panel 4 — Raw API Explorer
- Path input (e.g. `/admin/realms/enterprise-demo/clients`)
- Method selector: GET / POST / DELETE
- JSON body textarea (shown for POST)
- "Execute" button → fetch with the stored Bearer token
- Response: HTTP status badge + pretty-printed JSON

---

## Key Admin API Endpoints Reference

```
GET  /admin/realms/{realm}/users
POST /admin/realms/{realm}/users
GET  /admin/realms/{realm}/users/{id}
PUT  /admin/realms/{realm}/users/{id}
DELETE /admin/realms/{realm}/users/{id}
PUT  /admin/realms/{realm}/users/{id}/reset-password
GET  /admin/realms/{realm}/users/{id}/groups
GET  /admin/realms/{realm}/groups
GET  /admin/realms/{realm}/groups/{id}/members
GET  /admin/realms/{realm}/clients
GET  /admin/realms/{realm}/roles
GET  /admin/realms             (list all realms)
GET  /admin/serverinfo         (server metadata)
```

---

## CORS Considerations

CORS is not a concern for App 4's Admin API calls because all Keycloak requests are
made server-to-server by the Deno backend. The browser only communicates with the Deno
server at `http://localhost:3004`, which serves the same origin as the UI.

If you migrate App 4 back to direct browser→Keycloak calls, you would need `webOrigins: ["*"]`
on the `admin-cli` client in the master realm.

---

## Common Issues

**401 on token request**
`admin-api` user may not exist in the master realm, or the password is wrong, or the
user doesn't have the admin role in the master realm.

**403 on Admin API calls**
The `admin-api` user has a token but lacks admin permissions. Ensure the `admin` realm
role is assigned to `admin-api` in the **master** realm role mappings.

**Token expires during demo**
The admin-cli token lifetime is 60 seconds by default. The UI shows a countdown — click
"Get Token" again to refresh. To extend lifetime: Master realm → Realm settings →
Tokens → Access token lifespan.
