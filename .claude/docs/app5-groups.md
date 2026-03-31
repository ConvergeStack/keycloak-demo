# App 5 — Group-Based RBAC
**URL:** http://localhost:3005 | **Client:** `app5-groups` (public OIDC) | **Files:** `app5-groups/webapp/*.html`

## Pages (inner nav)
- `index.html` — login + user info
- `groups.html` — group hierarchy visualiser (highlights current user's groups)
- `permissions.html` — role-permission matrix + protected resource panels
- `setup.html` — setup instructions

## What It Demonstrates
Groups → roles → access decisions. Keycloak issues `realm_access.roles` and `groups` claims; the app enforces permissions by checking those claims client-side. RBAC logic lives in the **application**, not Keycloak.

## Login Flow
Identical to App 1 but uses `app5-groups` client and `http://localhost:3005/` redirect URI.

## Token Claims Used
```js
payload.preferred_username   // "alice"
payload.realm_access.roles   // ["admin", "viewer"]
payload.groups               // ["/admins"]
```
`groups` requires Group Membership mapper. `realm_access.roles` is auto-populated from group role mappings.

## Group → Role Inheritance
```
/admins                → admin, viewer
/engineering           → viewer
  /engineering/backend → manager (+viewer inherited)
  /engineering/frontend→ (viewer inherited only)
/sales                 → viewer
/operations            → viewer
```

## Permission Matrix
| Feature | admin | manager | viewer |
|---|---|---|---|
| View Dashboard | ✓ | ✓ | ✓ |
| Edit Records | ✓ | ✓ | — |
| Manage Users | ✓ | — | — |
| Delete Records | ✓ | — | — |
| View Reports | ✓ | ✓ | ✓ |
| Export Data | ✓ | ✓ | — |
| System Config | ✓ | — | — |

## Protected Panels (2×2 grid)
| Panel | Requires | Accessible to |
|---|---|---|
| User Management Console | admin | alice |
| Records Editor | manager OR admin | alice, bob |
| Analytics Dashboard | viewer (any) | all |
| System Configuration | admin | alice |

## Test Scenarios
| User | Roles | Sees |
|---|---|---|
| alice | admin, viewer | all 4 panels |
| bob | manager, viewer | Records + Analytics |
| carol/dave/eve | viewer | Analytics only |

## Keycloak Client Config
- Public, standard flow ON, redirect URI `http://localhost:3005/*`, web origins `*`
- Group Membership mapper: claim `groups`, full path ON, all token types ON

## Common Issues
| Issue | Fix |
|---|---|
| `realm_access` missing | User has no realm roles; check group role mappings |
| `groups` empty | Group Membership mapper not configured on `app5-groups` client |
| User in /admins but gets viewer only | Group role mappings not saved; verify in KC: Groups → admins → Role mapping |
