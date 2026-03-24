# Keycloak Enterprise Auth POC

A self-contained Proof of Concept demonstrating **Keycloak 26** as an enterprise identity provider. Five standalone demo apps cover every major auth pattern — OIDC, OAuth2 PKCE, SAML 2.0, Admin REST API, and Group-Based RBAC — all running from a single command.

Built for mid-level developers through system architects and security engineers who want to understand how Keycloak works without wading through documentation first.

---

## What's Covered

| App | Port | Protocol | Demonstrates |
|-----|------|----------|--------------|
| App 1 | 3001 | OIDC Authorization Code | Full code exchange, decoded JWT panels, token expiry, refresh |
| App 2 | 3002 | OAuth2 PKCE | Real-time verifier/challenge visualiser, SHA-256 computed in-browser |
| App 3 | 3003 | SAML 2.0 | XML POST binding, backend assertion parsing, attribute extraction |
| App 4 | 3004 | Admin REST API | Server-side token proxy (Deno), live CRUD on users/groups, raw API explorer |
| App 5 | 3005 | Group-Based RBAC | Permission matrix, protected panels, role inheritance via group hierarchy |

---

## Stack

| Layer | Technology |
|-------|-----------|
| Identity provider | Keycloak 26 (Quarkus, production mode) |
| Database | PostgreSQL 17 on the **host machine** (not containerised) |
| Container runtime | Podman + podman-compose (rootless) |
| App 1, 2, 5 | Static HTML + Alpine.js served by nginx:alpine |
| App 3 | Node.js 20 + Express + saml2-js |
| App 4 | Deno 2 HTTP server (token proxy + static file serving) |
| Frontend | Alpine.js from CDN — no build step, no bundler |

---

## Prerequisites

| Tool | Version | Install |
|------|---------|---------|
| Podman | ≥ 4.0 | [podman.io](https://podman.io/getting-started/installation) |
| podman-compose | ≥ 1.0 | `pip install podman-compose` |
| PostgreSQL | 17 (any recent) | [postgresql.org](https://www.postgresql.org/download/) |

---

## Database Setup

Keycloak connects to PostgreSQL running on your host machine. This only needs to be done once.

### 1. Create the database

```sql
CREATE DATABASE "keycloak-demo";
```

### 2. Allow connections from Podman's container network

Podman containers reach your host via `host.containers.internal`. The container subnet is typically `10.88.0.0/16` or `10.89.0.0/16` (check with `podman network inspect podman | grep subnet`).

**`postgresql.conf`:**
```
listen_addresses = '*'
```

**`pg_hba.conf`** (add before the `local all all` line):
```
host  keycloak-demo  postgres  10.88.0.0/16  md5
host  keycloak-demo  postgres  10.89.0.0/16  md5
```

Reload Postgres:
```bash
# macOS (Homebrew)
brew services restart postgresql@17

# Linux (systemd)
sudo systemctl reload postgresql
```

> **Tip:** For a local POC you can use `0.0.0.0/0  md5` as a catch-all and skip figuring out the exact subnet.

---

## Quick Start

```bash
git clone <repo-url> keycloak-demo
cd keycloak-demo
./start.sh
```

`start.sh` checks prerequisites, builds and starts all containers, waits for Keycloak to become healthy, and prints the service URLs. On a first run it will prompt you to complete the Keycloak setup.

To stop:
```bash
./stop.sh              # stops containers; PostgreSQL data persists
./stop.sh --reset      # stops containers AND wipes the Keycloak database
```

---

## Keycloak Setup (Manual — One Time)

Keycloak starts empty. You configure the realm, clients, groups, and users once via the Admin UI — it takes about 10 minutes and persists in PostgreSQL.

**Full step-by-step guide:** [`.claude/docs/keycloak-setup.md`](.claude/docs/keycloak-setup.md)

Here's what you'll create:

```
master realm
└── admin-api user (AdminApi1234!) with admin role  ← used by App 4

enterprise-demo realm
├── Roles:   admin, manager, viewer
├── Groups:  /admins              → admin + viewer
│            /engineering         → viewer
│            /engineering/backend → manager  (inherits viewer from /engineering)
│            /engineering/frontend             (inherits viewer from /engineering)
│            /sales               → viewer
│            /operations          → viewer
├── Clients: oidc-web-app, oauth2-pkce-app, http://localhost:3003/saml,
│            api-client, app5-groups
└── Users:   alice, bob, carol, dave, eve  (all password: Demo1234!)
```

---

## Test Accounts

All accounts are in the `enterprise-demo` realm. Password: **`Demo1234!`**

| User | Group | Effective Roles | Best for |
|------|-------|----------------|----------|
| alice | /admins | admin, viewer | App 5 — all 4 panels unlocked |
| bob | /engineering/backend | manager, viewer | App 5 — manager panels |
| carol | /engineering/frontend | viewer | App 5 — read-only |
| dave | /sales | viewer | App 1, 2 — basic OIDC/PKCE |
| eve | /operations | viewer | App 1, 2 — basic OIDC/PKCE |

**Admin API account** (master realm only): `admin-api` / `AdminApi1234!` — used by App 4.

---

## Development

All UI files are volume-mounted — edit and refresh the browser, no rebuild needed.

| App | Edit this file | Takes effect |
|-----|---------------|--------------|
| App 1 | `app1-oidc/webapp/index.html` | Instantly on browser refresh |
| App 2 | `app2-pkce/webapp/index.html` | Instantly on browser refresh |
| App 3 frontend | `app3-saml/index.html` | Instantly on browser refresh |
| App 3 backend | `app3-saml/server.js` | `podman-compose restart app3-saml` |
| App 4 frontend | `app4-admin-api/index.html` | Instantly on browser refresh |
| App 4 backend | `app4-admin-api/server.ts` | `podman-compose restart app4-admin-api` |
| App 5 | `app5-groups/webapp/index.html` | Instantly on browser refresh |

> **How hot reload works with Podman rootless:** `start.sh` runs `chmod -R a+rX` on the `webapp/` directories before starting containers. This gives nginx's worker process (which runs as UID 101 inside the container, mapping to an unprivileged subUID on the host) world-read access to the files. Web assets are public by nature, so this is the correct permission. New files you create in `webapp/` automatically inherit the directory's ACL on most systems, but if you add a file and get a 403, re-run `./start.sh` or run the chmod manually: `chmod -R a+rX app1-oidc/webapp app2-pkce/webapp app5-groups/webapp`

---

## Troubleshooting

### Keycloak won't start — database connection refused

1. Confirm `listen_addresses = '*'` in `postgresql.conf` and Postgres was reloaded
2. Confirm `pg_hba.conf` has an entry for the Podman container subnet
3. Confirm `keycloak-demo` database exists: `psql -U postgres -l`
4. Find the actual subnet: `podman network inspect podman | grep subnet`

### App 3 (SAML) crashes on startup

The Node server fetches the Keycloak SAML metadata descriptor on boot. If Keycloak isn't fully ready yet, it will fail. Restart App 3 once Keycloak is healthy:
```bash
podman-compose restart app3-saml
```

### nginx apps return 403 Forbidden

This is a Podman rootless permissions issue. The nginx worker process (UID 101) cannot read bind-mounted host files because that UID is unmapped in rootless mode. The fix — `user: root` on the nginx services in `podman-compose.yml` — is already applied. If it recurs, ensure the `podman-compose.yml` has `user: root` on `app1-oidc`, `app2-pkce`, and `app5-groups`.

### `groups` claim missing from token

The Group Membership mapper is not configured on the client. In Keycloak:
Clients → `app5-groups` → Client scopes → `app5-groups-dedicated` → Add mapper → Group Membership. Set claim name `groups`, full group path ON, all token types ON.

### App 4 Admin API returns 401

The `admin-api` user must exist in the **master** realm (not enterprise-demo) with the `admin` realm role assigned. See [`.claude/docs/keycloak-setup.md`](.claude/docs/keycloak-setup.md).

### View logs

```bash
podman-compose logs -f              # all services
podman-compose logs -f keycloak     # Keycloak only
podman-compose logs -f app3-saml    # SAML backend
```

### Export realm config after setup

```bash
podman exec -it keycloak-poc_keycloak_1 \
  /opt/keycloak/bin/kc.sh export \
  --dir /tmp --realm enterprise-demo --users realm_file

podman cp keycloak-poc_keycloak_1:/tmp/enterprise-demo-realm.json \
  ./keycloak/realm-export.json
```

---

## Project Structure

```
keycloak-demo/
├── start.sh                     # Start all services with preflight checks
├── stop.sh                      # Stop services; --reset wipes the database
├── podman-compose.yml
├── app1-oidc/
│   ├── Dockerfile               # FROM nginx:alpine
│   └── webapp/index.html        # OIDC Authorization Code Flow UI
├── app2-pkce/
│   ├── Dockerfile
│   └── webapp/index.html        # OAuth2 PKCE UI with step visualiser
├── app3-saml/
│   ├── Dockerfile               # FROM node:20-alpine
│   ├── server.js                # Express + saml2-js SP implementation
│   ├── package.json
│   └── index.html               # SAML frontend (served by Express)
├── app4-admin-api/
│   ├── Dockerfile               # FROM denoland/deno
│   ├── server.ts                # Deno token proxy + static file server
│   └── index.html               # Admin API UI
├── app5-groups/
│   ├── Dockerfile               # FROM nginx:alpine
│   └── webapp/index.html        # Group RBAC UI
├── keycloak/
│   ├── realm-export.json        # Reference only (not auto-imported)
│   └── themes/
│       ├── README.md            # ← Theme onboarding guide — start here
│       ├── enterprise-pro/      # Fully custom UI (dark brand panel + white form)
│       ├── enterprise-tokens/   # Token-system base (extends official KC v2 theme)
│       └── demo-client-brand/   # Example child brand (copy for new clients)
└── .claude/
    └── docs/                    # Per-app technical documentation (see below)
```

---

## Documentation

Detailed technical documentation for each component — flow internals, token claims, API endpoints, and troubleshooting — lives in `.claude/docs/`:

| File | Contents |
|------|----------|
| [`keycloak-setup.md`](.claude/docs/keycloak-setup.md) | Complete click-by-click Keycloak configuration guide |
| [`app1-oidc.md`](.claude/docs/app1-oidc.md) | OIDC Authorization Code Flow internals |
| [`app2-pkce.md`](.claude/docs/app2-pkce.md) | PKCE verifier/challenge implementation (RFC 7636) |
| [`app3-saml.md`](.claude/docs/app3-saml.md) | SAML 2.0 SP backend routes and assertion handling |
| [`app4-admin-api.md`](.claude/docs/app4-admin-api.md) | Deno token proxy architecture, Admin REST API reference |
| [`app5-groups.md`](.claude/docs/app5-groups.md) | Group role inheritance and permission matrix design |
| [`keycloak/themes/README.md`](keycloak/themes/README.md) | Login theme architecture, token reference, and client onboarding guide |

> **Note on `.claude/`:** This directory contains technical context files used during AI-assisted development of this project. They double as human-readable documentation and are worth reading if you're extending the POC.
