# Keycloak Enterprise Auth POC

POC showing Keycloak as enterprise IdP. Five standalone apps cover: OIDC auth code, OAuth2 PKCE, SAML 2.0, Admin REST API, group-based RBAC. Start: `podman-compose up --build -d`

## Stack
- Runtime: Podman + podman-compose (compose v3)
- IdP: Keycloak 24.0.5 (Quarkus, production mode, HTTP enabled via `KC_PROXY=edge`)
- DB: PostgreSQL 17 on **host** (not containerised); host: `host.containers.internal:5432`, db: `keycloak-demo`, user/pass: `postgres/postgres`
- Apps 1,2,5: nginx:alpine serving static HTML + Alpine.js (CDN, no build step)
- App 3: Node 20 + Express (SAML requires real backend for XML)
- App 4: Deno HTTP server (token proxy) + nginx for static pages
- Network: `keycloak-net` (single Podman bridge)

## Services
| Service | URL | Creds |
|---|---|---|
| Keycloak Admin | http://localhost:8080 | admin/admin |
| App 1 OIDC | http://localhost:3001 | — |
| App 2 PKCE | http://localhost:3002 | — |
| App 3 SAML | http://localhost:3003 | — |
| App 4 Admin API | http://localhost:3004 | admin-api/AdminApi1234! |
| App 5 Groups | http://localhost:3005 | — |

## Realm: `enterprise-demo`
**Clients:**
| Client ID | Protocol | Type | App |
|---|---|---|---|
| `oidc-web-app` | OIDC | Public | 1 |
| `oauth2-pkce-app` | OIDC | Public+PKCE | 2 |
| `http://localhost:3003/saml` | SAML | — | 3 |
| `api-client` | OIDC | Confidential | 4 (M2M) |
| `app5-groups` | OIDC | Public | 5 |

**Test users** (all in `enterprise-demo`, password `Demo1234!`):
| User | Group | Roles |
|---|---|---|
| alice | /admins | admin, viewer |
| bob | /engineering/backend | manager, viewer |
| carol | /engineering/frontend | viewer |
| dave | /sales | viewer |
| eve | /operations | viewer |

**Admin API user** (master realm): `admin-api` / `AdminApi1234!` — needs `admin` realm role in master.

## Directory Structure
```
keycloak-poc/
├── .claude/CLAUDE.md + docs/      ← context docs
├── podman-compose.yml
├── keycloak/
│   ├── realm-export.json          ← reference only (import disabled)
│   └── themes/
│       ├── enterprise-pro/        ← custom FTL+CSS theme
│       ├── enterprise-tokens/     ← CSS-variable base theme
│       └── demo-client-brand/     ← copy for new client brands
├── app1-oidc/   Dockerfile + webapp/*.html
├── app2-pkce/   Dockerfile + webapp/*.html
├── app3-saml/   Dockerfile + server.ts + *.html
├── app4-admin-api/ Dockerfile + server.ts + *.html + style.css
└── app5-groups/ Dockerfile + webapp/*.html
```

Each app has an inner nav bar and multiple pages. All pages are self-contained (no shared files between containers).

## Multi-Page Structure
- **App 1**: index (login+flow), profile, tokens, setup
- **App 2**: index (PKCE visualiser), profile, tokens, setup
- **App 3**: index (flow+login), profile, setup
- **App 4**: index (dashboard+login), users, groups, roles, analytics, explorer
- **App 5**: index, groups, permissions, setup

App 4 auth pattern: browser holds `sessionId` (UUID) in `sessionStorage` key `app4_session`; Deno holds actual token in `Map<sessionId, Session>`. All pages read this on `init()`.

## Common Commands
```bash
podman-compose up --build -d            # start all
podman-compose up keycloak              # keycloak only (debug)
podman-compose logs -f keycloak         # logs
podman-compose build app1-oidc && podman-compose up -d app1-oidc  # rebuild one app
podman-compose down                     # stop (keeps PG data)
# Hard reset KC: DROP/CREATE DATABASE "keycloak-demo" in PG, then restart keycloak
```

## Key Design Decisions
- No build step: Alpine.js from CDN, edit HTML → rebuild container = entire dev loop
- Auto-import disabled: realm-export.json is reference only; configure KC manually via UI
- `service_started` (not `service_healthy`) for app depends_on → apps start without waiting for KC healthcheck
- App 3: `selfsigned` npm package generates SP keypair at container startup
- App 4: all KC calls are server-to-server (Deno); browser never holds admin token; no CORS needed

## Themes (keycloak/themes/)
| Theme | Extends | Use |
|---|---|---|
| `enterprise-pro` | keycloak | Custom dark brand panel + white form + FTL |
| `enterprise-tokens` | keycloak | CSS-variable base, keeps KC layout |
| `demo-client-brand` | enterprise-tokens | Example child brand |

New brand: `cp -r keycloak/themes/demo-client-brand keycloak/themes/<name>`, edit `tokens-override.css`, set in KC Admin → Client → Advanced → Login Theme.

## Docs
- `.claude/docs/keycloak-setup.md` — full manual KC setup (realm, clients, users, groups)
- `.claude/docs/app1-oidc.md` — OIDC auth code flow details
- `.claude/docs/app2-pkce.md` — PKCE flow details
- `.claude/docs/app3-saml.md` — SAML 2.0 details
- `.claude/docs/app4-admin-api.md` — Admin API proxy + multi-page dashboard
- `.claude/docs/app5-groups.md` — Group RBAC details
