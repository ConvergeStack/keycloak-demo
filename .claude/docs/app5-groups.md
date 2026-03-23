# App 5 — Group-Based Access Control (RBAC)

**URL:** http://localhost:3005
**Files:** `app5-groups/Dockerfile`, `app5-groups/webapp/index.html`
**Keycloak client:** `app5-groups` (public OIDC)

> The Dockerfile is `FROM nginx:alpine` with `COPY webapp/ /usr/share/nginx/html/`.
> Editing `index.html` requires a rebuild: `podman-compose build app5-groups && podman-compose up -d app5-groups`

---

## What It Demonstrates

How Keycloak groups map to realm roles, and how those roles drive access control decisions
in an application. The login flow is the same as App 1 (OIDC auth code), but the focus
shifts entirely to what the token *means*: which permissions does this user have, which
panels can they see, and why.

Demonstrates that RBAC logic lives in the *application* — Keycloak just issues the token
with `realm_access.roles` and `groups` claims. The app enforces permissions by checking
those claims client-side.

---

## Role-Permission Matrix

The application defines permissions declaratively:

| Feature | admin | manager | viewer |
|---|---|---|---|
| View Dashboard | ✓ | ✓ | ✓ |
| Edit Records | ✓ | ✓ | — |
| Manage Users | ✓ | — | — |
| Delete Records | ✓ | — | — |
| View Reports | ✓ | ✓ | ✓ |
| Export Data | ✓ | ✓ | — |
| System Configuration | ✓ | — | — |

The UI renders this as a table. Cells the logged-in user can access are highlighted green;
denied cells are greyed out. The user's actual roles come from `realm_access.roles` in
the decoded access token.

---

## Login Flow

Identical to App 1. Uses `app5-groups` client ID and `http://localhost:3005/` redirect URI.

```js
// Auth redirect
http://localhost:8080/realms/enterprise-demo/protocol/openid-connect/auth
  ?response_type=code
  &client_id=app5-groups
  &redirect_uri=http://localhost:3005/
  &scope=openid profile email
  &state=<random>

// Token exchange
POST /realms/enterprise-demo/protocol/openid-connect/token
grant_type=authorization_code&code=X&redirect_uri=...&client_id=app5-groups
```

---

## Token Claims Used

```js
const payload = decodeJwt(access_token);

payload.preferred_username   // "alice"
payload.email                // "alice@demo.local"
payload.realm_access.roles   // ["admin", "viewer"]
payload.groups               // ["/admins"]
```

The `groups` claim requires the Group Membership mapper on the `app5-groups` client.
The `realm_access.roles` array is populated automatically based on the user's group role
mappings — no additional mapper needed.

---

## Group → Role Inheritance

Understanding how Keycloak's group role inheritance works is key to this demo:

```
/admins         → roles: admin, viewer
/engineering    → roles: viewer
  /backend      → roles: manager  (+viewer from parent)
  /frontend     → roles: (none, inherits viewer from /engineering)
/sales          → roles: viewer
/operations     → roles: viewer
```

So `bob` (in `/engineering/backend`) gets `manager` + `viewer` in his token — not from
direct role assignment but entirely through group membership.

---

## Protected Resource Panels

Four mock resource panels in a 2×2 grid:

| Panel | Required role | Users who can see it |
|---|---|---|
| User Management Console | `admin` | alice only |
| Records Editor | `manager` OR `admin` | alice, bob |
| Analytics Dashboard | any role (`viewer`+) | all logged-in users |
| System Configuration | `admin` | alice only |

Denied panels show: "🔒 Access denied — requires [role]" in red.

---

## Group Hierarchy Visualiser

The UI renders the full org hierarchy as an indented tree and highlights the groups
the current user belongs to (matched against `payload.groups`):

```
📁 /admins            ← highlighted if user is alice
📁 /engineering
  📁 /backend         ← highlighted if user is bob
  📁 /frontend        ← highlighted if user is carol
📁 /sales             ← highlighted if user is dave
📁 /operations        ← highlighted if user is eve
```

---

## Test Scenario

Log in with each user to observe different permission states:

| User | Roles in token | Sees which panels |
|---|---|---|
| alice | admin, viewer | All 4 panels unlocked |
| bob | manager, viewer | Records Editor + Analytics |
| carol | viewer | Analytics only |
| dave | viewer | Analytics only |
| eve | viewer | Analytics only |

---

## Keycloak Client Requirements

- Protocol: `openid-connect`
- Public client
- Standard flow enabled
- Redirect URI: `http://localhost:3005/*`
- Web origins: `*`
- **Group Membership mapper**: claim name `groups`, full path ON, all tokens ON

---

## Common Issues

**`realm_access` missing from token**
This is a built-in Keycloak claim — it should always be present if the user has any realm
roles. If it's missing, the user has no realm roles. Check group role mappings in Keycloak.

**`groups` claim missing or empty**
The Group Membership mapper is not configured on the `app5-groups` client.
Add it: Clients → app5-groups → Mappers → Add mapper → Group Membership.

**User sees "viewer" permissions but is in /admins**
The group role mappings may not have been saved correctly. In Keycloak, go to:
Groups → admins → Role mapping → confirm `admin` and `viewer` are listed.
Then check the user's token by logging into App 1 first, which shows the full decoded
access token with the `realm_access.roles` array.
