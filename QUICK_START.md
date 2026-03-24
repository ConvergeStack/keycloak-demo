# Quick Start — Keycloak POC Demo

## TL;DR — Start Everything in 2 Commands

```bash
cd /path/to/keycloak-demo
podman-compose up --build -d
```

## Access the Apps (After ~30 seconds for Keycloak startup)

| App | URL | Login | Use Case |
|-----|-----|-------|----------|
| **App 1** | http://localhost:3001 | alice / Demo1234! | OIDC Auth Code Flow |
| **App 2** | http://localhost:3002 | alice / Demo1234! | OAuth2 PKCE (legacy) |
| **App 3** | http://localhost:3003 | alice / Demo1234! | SAML 2.0 |
| **App 4** | http://localhost:3004 | admin-api / AdminApi1234! | Admin + Analytics ✨ |
| **App 5** | http://localhost:3005 | alice / Demo1234! | Groups RBAC |
| **App 6** | http://localhost:3006 | — | Mobile PKCE ✨ |
| **Keycloak** | http://localhost:8080 | admin / admin | Admin Console |

## What's New (✨)

### App 6 — Mobile PKCE Flow Demo
**What:** Interactive OAuth2 PKCE visualizer for mobile apps

**Try it:**
1. Go to http://localhost:3006
2. Click "🔐 Generate Challenge"
3. Copy auth URL and paste in browser
4. Log in as: alice / Demo1234!
5. Extract code from redirect
6. Paste code back in demo
7. Click "💱 Exchange Code"
8. See decoded tokens with all claims

**Why PKCE?** Most secure way to auth mobile/native apps

---

### App 4 — Enhanced Admin Dashboard
**What:** 5-tab analytics dashboard + user/group management

**Try it:**
1. Go to http://localhost:3004
2. Log in as: admin-api / AdminApi1234!
3. Click "🔄 Refresh Data"
4. Explore 5 tabs:
   - **Realm Overview** — User/group/client counts
   - **User Analytics** — Licensing quota (seats used %)
   - **Groups & Licensing** — Organization hierarchy + member distribution
   - **Client Activity** — Connected OAuth2/OIDC apps
   - **Roles** — Authorization roles

**Use Cases:**
- IT admins: Monitor licensing, users, groups
- Project managers: See org structure, group sizes
- Security: Audit connected apps, roles
- Compliance: Track seat usage, generate reports

---

## Demo Users (All Password: Demo1234!)

| User | Group | Roles |
|------|-------|-------|
| alice | /admins | admin, viewer |
| bob | /engineering/backend | manager, viewer |
| carol | /engineering/frontend | viewer |
| dave | /sales | viewer |
| eve | /operations | viewer |

## Admin User (For App 4)

| User | Password | Realm | Roles |
|------|----------|-------|-------|
| admin-api | AdminApi1234! | master | admin |

---

## Verify Everything Works

### Health Check
```bash
# Should see Keycloak responding
curl -s http://localhost:8080/health | jq '.

# Should see 6 containers running
podman ps --format "table {{.Names}}\t{{.Status}}"
```

### Quick Test
```bash
# Open all apps in browser
xdg-open http://localhost:3001  # or 'open' on macOS
xdg-open http://localhost:3006
xdg-open http://localhost:3004
```

---

## Stop Everything

```bash
podman-compose down
```

---

## Common Tasks

### Rebuild after code change
```bash
podman-compose build app4-admin-api && podman-compose up -d app4-admin-api
```

### View logs
```bash
podman-compose logs -f keycloak      # Keycloak logs
podman-compose logs -f app4-admin-api # App 4 logs
podman-compose logs -f app6-mobile-pkce # App 6 logs
```

### Reset Keycloak data (destructive)
```bash
# Connect to PostgreSQL on host machine
psql -U postgres -h localhost keycloak-demo -c "DROP DATABASE \"keycloak-demo\"; CREATE DATABASE \"keycloak-demo\";"
podman-compose up keycloak
```

---

## Docs

- **App 6 PKCE** → `./.claude/docs/app6-mobile-pkce.md`
- **App 4 Analytics** → `./.claude/docs/app4-admin-api-enhanced.md`
- **All 6 Apps** → `./APPS_SUMMARY.md`
- **Implementation** → `./IMPLEMENTATION_SUMMARY.md`
- **Setup** → `./.claude/docs/keycloak-setup.md`

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Keycloak won't start | Check PostgreSQL on host: `psql -U postgres -d keycloak-demo` |
| App 6 not responding | `podman ps` → verify container is running, check logs: `podman logs app6-mobile-pkce` |
| App 4 login fails | Verify admin-api user in master realm: http://localhost:8080 → admin / admin |
| "Cannot reach Keycloak" | Keycloak may still starting. Wait 30-60 seconds, then refresh. |

---

## Next: Full Docs

- 📖 Read `APPS_SUMMARY.md` for detailed feature overview
- 📖 Read individual app docs in `./.claude/docs/`
- 🎓 Try each app (start with App 1, end with App 6 for best learning flow)

---

**Happy demoing! 🚀**

