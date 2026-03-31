# Keycloak Manual Setup Guide
Admin UI: http://localhost:8080 — login with `admin`/`admin` (master realm).
Switch realms via the top-left dropdown — no re-login needed.

## Step 1 — Create Realm
Realm dropdown → Create realm → name: `enterprise-demo`, display: `Enterprise Demo`, enabled ON → Create

## Step 2 — Realm Roles
Realm roles (sidebar) → Create role for each:
- `admin` — Full access
- `manager` — Edit records
- `viewer` — Read-only

## Step 3 — Groups
Groups (sidebar) → Create group:
- `admins`, `engineering`, `sales`, `operations`

Under `engineering` → Sub groups tab → Create sub group: `backend`, `frontend`

Assign roles (group → Role mapping → Assign role):
| Group | Roles |
|---|---|
| admins | admin, viewer |
| engineering | viewer |
| engineering/backend | manager |
| sales | viewer |
| operations | viewer |

(engineering/frontend inherits `viewer` from parent — no direct assignment needed)

## Step 4 — Users
Users → Create new user for each. After saving: Credentials tab → Set password (Temporary OFF), Groups tab → Join group.

| User | Email | First | Last | Group | Password |
|---|---|---|---|---|---|
| alice | alice@demo.local | Alice | Admin | /admins | Demo1234! |
| bob | bob@demo.local | Bob | Backend | /engineering/backend | Demo1234! |
| carol | carol@demo.local | Carol | Frontend | /engineering/frontend | Demo1234! |
| dave | dave@demo.local | Dave | Sales | /sales | Demo1234! |
| eve | eve@demo.local | Eve | Ops | /operations | Demo1234! |

## Step 5 — Clients
Clients → Create client. Web Origins `*` required on all browser-facing clients.

### `oidc-web-app` (App 1)
- Protocol: OpenID Connect, public, standard flow ON, direct access ON
- Redirect: `http://localhost:3001/*`, post-logout: `http://localhost:3001/*`, web origins: `*`
- Mappers tab → Add mapper → Group Membership: name `groups`, claim `groups`, full path ON, all token types ON

### `oauth2-pkce-app` (App 2)
- Protocol: OpenID Connect, public, standard flow ON, direct access **OFF**
- Redirect: `http://localhost:3002/*`, post-logout: `http://localhost:3002/*`, web origins: `*`
- Advanced tab → PKCE Code Challenge Method: **S256**
- Same Group Membership mapper as above

### `http://localhost:3003/saml` (App 3)
- Protocol: SAML, client ID must be exactly `http://localhost:3003/saml`
- Valid redirect: `http://localhost:3003/*`, Master SAML Processing URL: `http://localhost:3003/saml/acs`
- Keys tab → Client signature required: OFF
- Advanced → Fine grain SAML endpoint → ACS POST Binding URL: `http://localhost:3003/saml/acs`
- Settings tab → Name ID format: `email`
- Mappers (Add mapper → by configuration):
  | Name | Type | Property | Attribute |
  |---|---|---|---|
  | email | User Property | email | email |
  | firstName | User Property | firstName | firstName |
  | lastName | User Property | lastName | lastName |
  | groups | Group list | — | groups (full path ON, single attr OFF) |

### `api-client` (App 4 M2M)
- Protocol: OpenID Connect, confidential, service accounts enabled ON, all flows OFF
- Credentials tab → client secret: `api-client-secret`
- Web origins: `*`

### `app5-groups` (App 5)
- Protocol: OpenID Connect, public, standard flow ON, direct access ON
- Redirect: `http://localhost:3005/*`, post-logout: `http://localhost:3005/*`, web origins: `*`
- Same Group Membership mapper as App 1

## Step 6 — Admin API User (master realm)
Switch to **master** realm (top-left dropdown).
Users → Create new user:
- Username: `admin-api`, Email: `admin-api@demo.local`, Email verified: ON
- Credentials: `AdminApi1234!`, Temporary: OFF
- Role mapping → Assign role → realm roles → assign **admin**

## Step 7 — Verify
1. App 1 (3001) — Login as alice, see token payloads
2. App 2 (3002) — Start PKCE Login, watch 5-step visualiser
3. App 3 (3003) — Login via SAML, see assertion attributes
4. App 4 (3004) — Login as admin-api/AdminApi1234!, list users
5. App 5 (3005) — Login as different users, observe permission matrix

## Export Realm (backup)
```bash
podman exec -it keycloak-poc_keycloak_1 \
  /opt/keycloak/bin/kc.sh export --dir /tmp/export --realm enterprise-demo --users realm_file
podman cp keycloak-poc_keycloak_1:/tmp/export/enterprise-demo-realm.json ./keycloak/realm-export.json
```
