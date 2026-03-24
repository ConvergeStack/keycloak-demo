# Keycloak Enterprise Auth POC — Claude Context

This file is read automatically by Claude when working in this project.
It provides full context about the codebase, architecture, and conventions.

---

## Project Purpose

A self-contained Proof of Concept demonstrating Keycloak as an enterprise identity provider.
Five standalone demo apps cover every major auth pattern: OIDC auth code flow, OAuth2 PKCE,
SAML 2.0, Admin REST API CRUD, and group-based access control (RBAC).

Everything runs via a single `podman-compose up --build -d`.

---

## Runtime Stack

| Layer | Technology |
|---|---|
| Container runtime | Podman + podman-compose (docker-compose v3 syntax) |
| Identity provider | Keycloak 24.0.5 (Quarkus, production mode) |
| Database | PostgreSQL 17 on the **host machine** (not containerised) |
| App 1, 2, 4, 5 | Static HTML + Alpine.js served by nginx:alpine |
| App 3 | Node.js 20 + Express (needs real backend for SAML XML) |
| Frontend JS | Alpine.js from CDN — no build step, no bundler |
| Network | Single Podman bridge network: `keycloak-net` |

---

## Directory Structure

```
keycloak-poc/
├── .claude/
│   ├── CLAUDE.md                  ← you are here
│   └── docs/
│       ├── keycloak-setup.md      ← full manual Keycloak config guide
│       ├── app1-oidc.md
│       ├── app2-pkce.md
│       ├── app3-saml.md
│       ├── app4-admin-api.md
│       └── app5-groups.md
├── podman-compose.yml
├── README.md
├── keycloak/
│   ├── realm-export.json          ← reference only; import is disabled
│   └── themes/
│       ├── README.md              ← theme onboarding guide and token reference
│       ├── enterprise-pro/        ← fully custom UI theme (custom FTL + CSS)
│       ├── enterprise-tokens/     ← token-system base (extends official KC v2)
│       └── demo-client-brand/     ← example child brand; copy for new clients
├── app1-oidc/
│   ├── Dockerfile                 ← FROM nginx:alpine
│   └── index.html                 ← ~890 lines, full OIDC flow
├── app2-pkce/
│   ├── Dockerfile
│   └── index.html                 ← ~660 lines, PKCE step visualiser
├── app3-saml/
│   ├── Dockerfile                 ← FROM node:20-alpine
│   ├── package.json
│   ├── server.js                  ← Express + saml2-js + selfsigned
│   └── index.html                 ← Alpine.js frontend
├── app4-admin-api/
│   ├── Dockerfile
│   └── index.html                 ← ~970 lines, direct browser→KC API calls
└── app5-groups/
    ├── Dockerfile
    └── index.html                 ← ~760 lines, RBAC permission matrix
```

---

## Service URLs

| Service | URL | Notes |
|---|---|---|
| Keycloak Admin | http://localhost:8080 | admin / admin |
| App 1 — OIDC | http://localhost:3001 | Authorization Code Flow |
| App 2 — PKCE | http://localhost:3002 | OAuth2 PKCE with visualiser |
| App 3 — SAML | http://localhost:3003 | SAML 2.0 SP-initiated SSO |
| App 4 — Admin API | http://localhost:3004 | REST API CRUD demo |
| App 5 — Groups | http://localhost:3005 | Group-based RBAC |

---

## Keycloak Configuration

Keycloak runs in **production mode** (`start`) with HTTP enabled (no TLS in this POC).
Auto-import is disabled — realm must be configured manually via the UI.

See `.claude/docs/keycloak-setup.md` for the complete step-by-step setup guide.

### Required realm: `enterprise-demo`

Clients the apps depend on:

| Client ID | Protocol | Type | Used by |
|---|---|---|---|
| `oidc-web-app` | OIDC | Public | App 1 (port 3001) |
| `oauth2-pkce-app` | OIDC | Public + PKCE | App 2 (port 3002) |
| `http://localhost:3003/saml` | SAML | — | App 3 (port 3003) |
| `api-client` | OIDC | Confidential | App 4 (service account) |
| `app5-groups` | OIDC | Public | App 5 (port 3005) |

Admin API user (in **master** realm): `admin-api` / `AdminApi1234!`

### Test accounts (all in `enterprise-demo` realm, password `Demo1234!`)

| User | Group | Effective Roles |
|---|---|---|
| alice | /admins | admin, viewer |
| bob | /engineering/backend | manager, viewer |
| carol | /engineering/frontend | viewer |
| dave | /sales | viewer |
| eve | /operations | viewer |

---

## Database Connection

Keycloak connects to PostgreSQL 17 running on the **host machine**, not a container.

```
Host:     host.containers.internal  (Podman magic hostname → host machine)
Port:     5432
Database: keycloak-demo
User:     postgres
Password: postgres
```

The host's `pg_hba.conf` must allow connections from Podman's subnet (typically `10.88.0.0/16`
or `10.89.0.0/16`). See README.md troubleshooting section.

---

## Common Operations

### Start everything
```bash
podman-compose up --build -d
```

### Start only Keycloak (for debugging)
```bash
podman-compose up keycloak
```

### View Keycloak logs
```bash
podman-compose logs -f keycloak
```

### Rebuild a single app after editing its HTML
```bash
podman-compose build app1-oidc && podman-compose up -d app1-oidc
```

### Tear down (keeps Postgres data on host)
```bash
podman-compose down
```

### Hard reset Keycloak (wipes KC config from Postgres — destructive)
Connect to Postgres and run: `DROP DATABASE "keycloak-demo"; CREATE DATABASE "keycloak-demo";`
Then restart: `podman-compose up -d keycloak`

---

## Key Design Decisions

- **No build step for frontend**: All five app UIs use Alpine.js loaded from CDN.
  Editing `index.html` then rebuilding the nginx container is the entire dev loop.

- **Auto-import disabled**: The realm-export.json exists as a reference document
  but is not mounted or imported. Keycloak is configured manually via UI.
  This avoids permission issues with Podman rootless bind-mounts and schema
  version mismatches between Keycloak versions.

- **Production mode with HTTP**: `KC_PROXY=edge` + `--http-enabled=true` lets
  Keycloak run in production mode without requiring TLS certificates for a local POC.

- **App containers use `service_started`** (not `service_healthy`) for their
  `depends_on` condition, so they start immediately without waiting for the
  Keycloak healthcheck probe to pass.

- **SAML app uses `selfsigned`** npm package to generate the SP keypair at
  container startup. No pre-generated keys to manage.

- **Admin API app makes direct browser→Keycloak calls**: No backend proxy needed
  because Keycloak's admin API supports CORS and `webOrigins: ["*"]` is set on
  the `admin-cli` client.

---

## Per-App Documentation

- [App 1 — OIDC Auth Code Flow](.claude/docs/app1-oidc.md)
- [App 2 — OAuth2 PKCE](.claude/docs/app2-pkce.md)
- [App 3 — SAML 2.0](.claude/docs/app3-saml.md)
- [App 4 — Admin REST API](.claude/docs/app4-admin-api.md)
- [App 5 — Group-Based RBAC](.claude/docs/app5-groups.md)
- [Keycloak Manual Setup Guide](.claude/docs/keycloak-setup.md)

---

## Login Themes

Two custom login themes live in `keycloak/themes/`. Full onboarding instructions,
token reference, and upgrade notes are in the themes README:

- [Theme Onboarding Guide](keycloak/themes/README.md)

### Theme summary

| Theme | Extends | Use case |
|---|---|---|
| `enterprise-pro` | `keycloak` | Fully custom UI — dark brand panel, white form, custom FTL |
| `enterprise-tokens` | `keycloak` | Token-system base — keeps KC's official layout, exposes CSS variables |
| `demo-client-brand` | `enterprise-tokens` | Example child brand — copy this to onboard a new client |

### Adding a new client brand (short form)

```bash
cp -r keycloak/themes/demo-client-brand keycloak/themes/<client-name>
# Edit keycloak/themes/<client-name>/login/resources/css/tokens-override.css
# Keycloak Admin → Client → Advanced → Login Theme → <client-name>
```

See [`keycloak/themes/README.md`](keycloak/themes/README.md) for the full token
reference and upgrade procedure.
