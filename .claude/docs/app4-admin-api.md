# App 4 — Admin REST API Dashboard
**URL:** http://localhost:3004 | **Files:** `app4-admin-api/server.ts` + `*.html` + `style.css`
**Login:** `admin-api` / `AdminApi1234!` (master realm)

## Pages (inner nav)
- `index.html` — dashboard stats + login
- `users.html` — user CRUD, bulk actions, export/import
- `groups.html` — group tree + member lists
- `roles.html` — realm roles + assignments
- `analytics.html` — realm analytics tabs
- `explorer.html` — raw Admin API explorer

## Architecture: Deno Token Proxy
Browser holds only a UUID `sessionId` in `sessionStorage` key `app4_session` (value: `{sessionId, tokenInfo}`). Deno stores the actual KC admin token in `Map<string, Session>`. All pages read sessionStorage on `init()` — if missing, show "Please login" with link to `/`.

```
Browser POST /api/login {username, password}
→ Deno: POST keycloak:8080/realms/master/.../token (ROPC grant)
→ Deno stores token, returns {sessionId, tokenInfo}
→ All subsequent requests: X-Session-Id: <uuid> header
→ Deno proxies to KC Admin API server-to-server (no CORS needed)
```

## server.ts Route Summary
**Static:** `GET /` → index.html, `GET /style.css`, inner pages array: `/dashboard.html /users.html /groups.html /roles.html /analytics.html /explorer.html`

**Auth:** `POST /api/login`

**Users:**
```
GET    /api/users?realm=&search=&first=&max=
POST   /api/users?realm=                     (create + set password)
GET    /api/users/:id?realm=
PUT    /api/users/:id?realm=
DELETE /api/users/:id?realm=
GET    /api/users/:id/sessions?realm=
DELETE /api/users/:id/sessions?realm=
GET    /api/users/:id/groups?realm=
PUT    /api/users/:id/groups/:groupId?realm=
DELETE /api/users/:id/groups/:groupId?realm=
GET    /api/users/:id/roles?realm=
POST   /api/users/:id/reset-password?realm=
POST   /api/users/:id/send-verify-email?realm=
DELETE /api/users/:id/brute-force?realm=
GET    /api/users/export?realm=              (enriched JSON with groups+roles, file download)
POST   /api/users/import?realm=             (create/update users, resolve group paths, set passwords)
```

**Groups/Roles/Analytics:**
```
GET /api/groups?realm=
GET /api/groups/:id/members?realm=
GET /api/realms
GET /api/roles?realm=
GET /api/roles/:name/users?realm=
POST /api/explore                            (raw proxy: {path, method, body})
GET /api/analytics/realm-overview
GET /api/analytics/users-by-group
GET /api/analytics/users-timeline
GET /api/analytics/client-stats
GET /api/analytics/realm-roles
GET /api/analytics/dashboard
```

## Export/Import Feature (users.html)
**Export** (`GET /api/users/export`): Fetches all users (max 1000), enriches with groups+roles in parallel, returns dated JSON file. Passwords excluded (KC API never returns them).

**Import** (`POST /api/users/import`): Accepts `{users: [...], overwrite?: boolean}`. Each user may have optional `password` field and `groups` as path strings (e.g. `/admins`). Server pre-fetches all groups once to build path→id map, then creates or updates users, sets passwords, assigns groups. Returns `{total, created, updated, skipped, errors: [{username, error}]}`.

## users.html Alpine.js State
```js
selectedIds: new Set()   // bulk selection (reassign new Set to trigger reactivity)
sortCol, sortDir         // column sorting
currentPage, pageSize    // pagination
showIOPanel, ioTab       // export/import panel
importJson, importOverwrite, importResults
```

## Create User Pattern (2 API calls)
1. `POST /users` → get user ID from `Location` header: `location.split('/').pop()`
2. `PUT /users/{id}/reset-password` → `{type:"password", value:"...", temporary:false}`

## Common Issues
| Issue | Fix |
|---|---|
| 401 on login | admin-api doesn't exist in master realm, wrong password, or missing admin role |
| 403 on API calls | admin-api has token but lacks admin realm role in master |
| Token expires (60s default) | Click login again; extend: master realm → Realm Settings → Tokens → Access Token Lifespan |
| Export shows no groups/roles | KC API enrichment failed; check server logs |
