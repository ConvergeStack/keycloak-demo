# Keycloak Manual Setup Guide

Complete step-by-step instructions to configure Keycloak from scratch via the Admin UI.
Follow these steps after Keycloak starts for the first time at http://localhost:8080.

Admin credentials: `admin` / `admin`

---

## How Admin UI login and realm switching works

You always log into the Admin Console using the **master realm admin account** (`admin` / `admin`).
There is no separate login for the enterprise-demo realm — the single admin account can manage
all realms.

To work in a specific realm, log in once and then **switch realms** using the dropdown in the
top-left corner of the Admin UI (it shows the currently active realm name). Switching realms
does not require logging out and back in.

- **master realm** — contains the `admin` superuser, `admin-api` service user, and the `admin-cli` client
- **enterprise-demo realm** — contains all the demo clients, roles, groups, and users

> Any time a step below says "navigate to Clients / Groups / Users", it means within whichever
> realm is currently selected in the top-left dropdown.

---

## Step 1 — Create the Realm

1. Log in to http://localhost:8080 with `admin` / `admin`
2. Click the realm dropdown (top-left, shows "Keycloak" or "master")
3. Click **Create realm**
4. Set **Realm name**: `enterprise-demo`
5. Set **Display name**: `Enterprise Demo`
6. Toggle **Enabled**: ON
7. Click **Create**

---

## Step 2 — Create Realm Roles

Navigate to **Realm roles** in the left sidebar.

Create each of these three roles (click **Create role** for each):

| Role name | Description |
|---|---|
| `admin` | Full system access |
| `manager` | Can edit records and manage content |
| `viewer` | Read-only access |

No composite roles needed — leave all settings at defaults.

---

## Step 3 — Create Group Hierarchy

Navigate to **Groups** in the left sidebar.

### Top-level groups (create these first)

Click **Create group** for each:
- `admins`
- `engineering`
- `sales`
- `operations`

### Sub-groups under `engineering`

Click on the `engineering` group → **Sub groups** tab → **Create sub group**:
- `backend`
- `frontend`

### Assign realm roles to groups

For each group, click the group name → **Role mapping** tab → **Assign role** (filter by realm roles):

| Group | Roles to assign |
|---|---|
| `admins` | `admin`, `viewer` |
| `engineering` | `viewer` |
| `engineering > backend` | `manager` |
| `engineering > frontend` | *(none — inherits `viewer` from parent)* |
| `sales` | `viewer` |
| `operations` | `viewer` |

> **Note:** Keycloak inherits roles from parent groups, so members of `/engineering/backend`
> get both `manager` (from the backend group) and `viewer` (inherited from engineering).

---

## Step 4 — Create Users

Navigate to **Users** → **Create new user** for each:

### alice
| Field | Value |
|---|---|
| Username | `alice` |
| Email | `alice@demo.local` |
| First name | `Alice` |
| Last name | `Admin` |
| Email verified | ON |

After saving → **Credentials** tab → **Set password**: `Demo1234!`, Temporary: OFF

After saving → **Groups** tab → **Join group**: `/admins`

---

### bob
| Field | Value |
|---|---|
| Username | `bob` |
| Email | `bob@demo.local` |
| First name | `Bob` |
| Last name | `Backend` |
| Email verified | ON |

Password: `Demo1234!` | Group: `/engineering/backend`

---

### carol
| Field | Value |
|---|---|
| Username | `carol` |
| Email | `carol@demo.local` |
| First name | `Carol` |
| Last name | `Frontend` |
| Email verified | ON |

Password: `Demo1234!` | Group: `/engineering/frontend`

---

### dave
| Field | Value |
|---|---|
| Username | `dave` |
| Email | `dave@demo.local` |
| First name | `Dave` |
| Last name | `Sales` |
| Email verified | ON |

Password: `Demo1234!` | Group: `/sales`

---

### eve
| Field | Value |
|---|---|
| Username | `eve` |
| Email | `eve@demo.local` |
| First name | `Eve` |
| Last name | `Ops` |
| Email verified | ON |

Password: `Demo1234!` | Group: `/operations`

---

## Step 5 — Create Clients

Navigate to **Clients** → **Create client** for each below.

> **Web Origins and CORS** — every client that is called directly from a browser page must
> have its **Web Origins** set. This field lives under **Settings → Access settings → Web Origins**
> on each client. It controls which browser origins Keycloak will include in CORS
> `Access-Control-Allow-Origin` response headers. An empty list means all cross-origin
> requests are rejected.
>
> For this POC, `*` (allow all) is fine. If you want to be precise, add one line per port:
> `http://localhost:3001`, `http://localhost:3002`, …, `http://localhost:3005`.
>
> **SAML clients (App 3) do not need Web Origins** — the browser only POSTs to the Node
> backend, which talks to Keycloak server-side without CORS constraints.

---

### Client 1: `oidc-web-app` (used by App 1)

**General settings:**
- Client ID: `oidc-web-app`
- Name: `OIDC Web App`
- Protocol: `OpenID Connect`

**Capability config:**
- Client authentication: OFF (public client)
- Standard flow: ON
- Direct access grants: ON
- All others: OFF

**Login settings:**
- Valid redirect URIs: `http://localhost:3001/*`
- Valid post logout redirect URIs: `http://localhost:3001/*`
- Web origins: `*`

**Save**, then go to the **Mappers** tab → **Add mapper** → **By configuration** → **Group Membership**:
- Name: `groups`
- Token Claim Name: `groups`
- Full group path: ON
- Add to ID token: ON
- Add to access token: ON
- Add to userinfo: ON

---

### Client 2: `oauth2-pkce-app` (used by App 2)

**General settings:**
- Client ID: `oauth2-pkce-app`
- Name: `OAuth2 PKCE App`
- Protocol: `OpenID Connect`

**Capability config:**
- Client authentication: OFF (public client)
- Standard flow: ON
- Direct access grants: OFF

**Login settings:**
- Valid redirect URIs: `http://localhost:3002/*`
- Valid post logout redirect URIs: `http://localhost:3002/*`
- Web origins: `*`

**Advanced tab** → **Proof Key for Code Exchange Code Challenge Method**: `S256`

**Mappers tab** → Add **Group Membership** mapper (same settings as above, claim name `groups`).

---

### Client 3: `http://localhost:3003/saml` (used by App 3)

**General settings:**
- Client ID: `http://localhost:3003/saml`
- Name: `SAML Web App`
- Protocol: `SAML`

**Login settings:**
- Valid redirect URIs: `http://localhost:3003/*`
- Master SAML Processing URL: `http://localhost:3003/saml/acs`
- Base URL: `http://localhost:3003/`

**SAML capabilities (Keys tab):**
- Client signature required: OFF

**Advanced → Fine grain SAML endpoint config:**
- Assertion Consumer Service POST Binding URL: `http://localhost:3003/saml/acs`

**Mappers tab** → **Add mapper** (by configuration) for each:

| Name | Mapper type | Property / Attribute | Attribute name |
|---|---|---|---|
| `email` | User Property | `email` | `email` |
| `firstName` | User Property | `firstName` | `firstName` |
| `lastName` | User Property | `lastName` | `lastName` |
| `groups` | Group list | — | `groups` |

For the Groups mapper: set **Attribute name**: `groups`, **Full group path**: ON, **Single attribute**: OFF.

> **Name ID format:** Under the **Settings** tab, set **Name ID format** to `email`.

---

### Client 4: `api-client` (M2M / service account)

**General settings:**
- Client ID: `api-client`
- Name: `API Client (M2M)`
- Protocol: `OpenID Connect`

**Capability config:**
- Client authentication: ON (confidential)
- Service accounts enabled: ON
- All flow toggles: OFF

**Credentials tab:** Set client secret to `api-client-secret`

**Login settings:**
- Web origins: `*`

---

### Client 5: `app5-groups` (used by App 5)

**General settings:**
- Client ID: `app5-groups`
- Name: `Groups Demo App`
- Protocol: `OpenID Connect`

**Capability config:**
- Client authentication: OFF (public client)
- Standard flow: ON
- Direct access grants: ON

**Login settings:**
- Valid redirect URIs: `http://localhost:3005/*`
- Valid post logout redirect URIs: `http://localhost:3005/*`
- Web origins: `*`

**Mappers tab** → Add **Group Membership** mapper (claim name `groups`, full path ON, all token types ON).

---

## Step 6 — Admin API User (master realm)

This user is used by App 4 to authenticate against the Admin REST API.
The `admin-cli` client (also in master realm) also needs its Web Origins set here — see the
CORS note in Step 5 and the Troubleshooting section in README.md.

1. Switch to the **master** realm using the top-left dropdown (it currently shows `enterprise-demo`)
2. Navigate to **Users** → **Create new user**
3. Username: `admin-api`, Email: `admin-api@demo.local`, Email verified: ON
4. **Credentials** tab → Set password: `AdminApi1234!`, Temporary: OFF
5. **Role mapping** tab → **Assign role** → filter by clients → select `admin-cli` client → assign the **admin** role (or use realm role `admin` if available in master)

> **Alternative:** Assign the built-in `admin` realm role of the master realm directly.
> Under **Role mapping** → filter by realm roles → assign `admin`.

---

## Step 7 — Verify Setup

After completing the above, verify each app works:

1. **App 1** (http://localhost:3001) — click "Login with Keycloak", log in as `alice`, see token payloads
2. **App 2** (http://localhost:3002) — click "Start PKCE Login", watch the 5-step PKCE visualiser
3. **App 3** (http://localhost:3003) — click "Login via SAML", see SAML assertion attributes
4. **App 4** (http://localhost:3004) — click "Get Token" with `admin-api` / `AdminApi1234!`, list users
5. **App 5** (http://localhost:3005) — log in as different users, observe permission matrix changes

---

## Keycloak Export (for backup / re-import)

Once configured, export the realm for future use:

```bash
podman exec -it keycloak-poc_keycloak_1 \
  /opt/keycloak/bin/kc.sh export \
  --dir /tmp/export \
  --realm enterprise-demo \
  --users realm_file

podman cp keycloak-poc_keycloak_1:/tmp/export/enterprise-demo-realm.json \
  ./keycloak/realm-export.json
```

The exported file can then be used with `--import-realm` in the future (note: re-enable the
volume mount and command flag in `podman-compose.yml`, keeping the permission fix in mind —
the file must be world-readable: `chmod 644 keycloak/realm-export.json`).
