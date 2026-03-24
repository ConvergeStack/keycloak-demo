# Keycloak POC — Complete Demo Apps Summary

## All 6 Apps at a Glance

| App | Port | Purpose | Auth Pattern | Backend | Key Feature |
|-----|------|---------|--------------|---------|-------------|
| **App 1 — OIDC** | 3001 | Web login | Authorization Code Flow | Nginx | Interactive step visualizer |
| **App 2 — PKCE** | 3002 | Mobile-safe login | OAuth2 PKCE | Nginx | PKCE code challenge visualization |
| **App 3 — SAML** | 3003 | Enterprise SSO | SAML 2.0 | Node.js/Express | XML assertion viewer |
| **App 4 — Admin API** | 3004 | User/group management + analytics | Master realm admin | Deno | Dashboard with 5 analytics panels |
| **App 5 — Groups** | 3005 | Group-based access control | OIDC + groups | Nginx | Permission matrix by group |
| **App 6 — Mobile PKCE** | 3006 | Mobile auth visualization | OAuth2 PKCE | Deno | Swagger-like request/response inspector |

---

## What's New in This Update

### ✨ App 6 — Mobile Client PKCE Flow Demo

A new **Deno-based web UI** that interactively demonstrates the PKCE (Proof Key for Code Exchange) flow recommended for mobile and native applications.

**Key Features:**
- 🔐 **Code Challenge Generation** — Generates random verifier and SHA-256 challenge
- 📱 **Authorization URL Display** — Shows complete redirect URL with all parameters
- 💱 **Code Exchange** — Exchange authorization code + verifier for tokens
- 🔄 **Token Refresh** — Demonstrates refresh token flow for token renewal
- 📋 **JWT Decoding** — Displays decoded access & refresh tokens with all claims
- 🎨 **Swagger-like UI** — Request/response inspector for technical understanding

**Why PKCE?**
- ✅ Code verifier never exposed (most secure mobile flow)
- ✅ No client secret required (suitable for public/native apps)
- ✅ Recommended by OAuth 2.0 security best practices (RFC 7636)
- ✅ Works perfectly for iOS, Android, desktop apps

**Access:** http://localhost:3006

---

### 📊 App 4 Enhanced — Admin Dashboard with Analytics

The existing App 4 (Admin REST API) has been significantly enhanced with a **5-panel analytics dashboard** providing real-time metrics for IT teams and project managers.

**New Analytics Panels:**

1. **Realm Overview** — Total users, groups, clients, health status
2. **User Analytics** — User count, growth trends, licensing utilization (quota tracking)
3. **Groups & Licensing** — User distribution across organization, largest groups, group hierarchy visualization
4. **Client Activity** — Connected OAuth2/OIDC clients, public vs. confidential classification
5. **Roles** — Realm roles, composite vs. atomic roles, authorization structure

**Key Features:**
- 🎯 **Real-time Metrics** — One-click refresh loads all analytics in parallel
- 📈 **Licensing Dashboard** — Track seat usage against configured quota (default 500 seats)
- 🏢 **Organization Visualization** — Hierarchical group tree with member counts at each level
- 🔐 **Server-side Token Proxy** — Admin token never exposed to browser
- 🔌 **Connected Apps View** — See all integrated OAuth2/OIDC clients and their status
- 📋 **Tabbed Interface** — Switch between different analytics views

**New API Endpoints (all behind admin auth):**
```
GET  /api/analytics/realm-overview        → Realm stats summary
GET  /api/analytics/users-timeline         → User growth trends
GET  /api/analytics/users-by-group         → User distribution + hierarchy
GET  /api/analytics/client-stats           → Connected client info
GET  /api/analytics/realm-roles            → Role definitions
```

**Access:** http://localhost:3004

---

## Coverage Matrix

### Web-Based Login
| Pattern | App | Status |
|---------|-----|--------|
| OpenID Connect (Auth Code Flow) | App 1 | ✅ Full |
| OAuth2 PKCE (Mobile-friendly) | App 2 / App 6 | ✅ Full (now with interactive demo) |
| SAML 2.0 (Enterprise) | App 3 | ✅ Full |

### Mobile/Native Login
| Pattern | App | Status |
|---------|-----|--------|
| OAuth2 PKCE (Recommended) | App 6 | ✅ **NEW**: Interactive visualizer |
| Authorization Code Flow | — | ⚠️ Vulnerable to code interception |
| Implicit Flow | — | ❌ Deprecated (OAuth 2.0 Security Best Practices) |

### Admin/Analytics
| Feature | App | Status |
|---------|-----|--------|
| User Management (CRUD) | App 4 | ✅ Full |
| Group Management | App 4 & App 5 | ✅ Full |
| Group-based RBAC | App 5 | ✅ Full |
| **Analytics Dashboard** | App 4 | ✅ **NEW**: 5 metrics panels |
| **Licensing Metrics** | App 4 | ✅ **NEW**: Quota tracking |
| **Client Management** | App 4 | ✅ **NEW**: Activity view |
| **User Distribution** | App 4 | ✅ **NEW**: Hierarchy visualization |

---

## For IT Teams & Project Managers

### App 4 Analytics Use Cases

**Licensing Compliance:**
- Monitor seat usage against your license quota
- Alert when utilization exceeds 80%
- Plan capacity for team growth
- Export metrics for vendor reconciliation

**Organizational Visibility:**
- See complete user distribution across departments
- Identify over-sized groups that need splitting
- Understand organizational structure from IAM perspective
- Track group membership changes

**Security & Audits:**
- View all integrated OAuth2/OIDC clients
- Identify deprecated or unused apps
- Audit which apps have access to your identity provider
- Track role-based access control (RBAC) structure

**Operational Health:**
- One-glance realm status
- User count trending
- Client activity summary
- Role structure review

---

## For Technical Deep Dives

### App 6 PKCE Demo

**Learn:**
1. How PKCE protects mobile apps from authorization code interception
2. Code challenge generation (SHA-256 based)
3. Code verifier vs. code challenge concepts
4. Token exchange with proof of possession
5. Refresh token rotation
6. JWT token structure and claims

**Interactive:** Click "Generate Challenge" → see values → Copy authorization URL → Paste code → Exchange for tokens → See decoded JWT

**Perfect for:**
- Security engineers learning OAuth2 best practices
- Mobile developers implementing auth in iOS/Android
- API designers securing native clients
- Team training on modern authentication

### App 4 Server Architecture

**Learn:**
- Deno HTTP server patterns
- Token proxy pattern (server-side storage of secrets)
- Session management with UUID session IDs
- Parallel API aggregation (Promise.all)
- Admin API endpoint structure
- Group tree recursion

---

## Quick Start

### Start Everything
```bash
podman-compose up --build -d
```

### Access the Apps
```
App 1 (OIDC):           http://localhost:3001
App 2 (PKCE old):       http://localhost:3002
App 3 (SAML):           http://localhost:3003
App 4 (Admin + Analytics): http://localhost:3004
App 5 (Groups RBAC):    http://localhost:3005
App 6 (Mobile PKCE):    http://localhost:3006
Keycloak Admin:         http://localhost:8080
```

### Test App 6 (Mobile PKCE)
1. Navigate to http://localhost:3006
2. Click "🔐 Generate Challenge"
3. See generated code verifier and challenge
4. Copy authorization URL into browser address bar
5. Log in as: alice / Demo1234!
6. Keycloak redirects to callback with `?code=...`
7. Extract the code and paste into demo UI
8. Click "💱 Exchange Code for Tokens"
9. See decoded access & refresh tokens with all claims

### Test App 4 Analytics
1. Navigate to http://localhost:3004
2. Log in with: admin-api / AdminApi1234!
3. Click "🔄 Refresh Data"
4. Explore tabs: Overview → Users → Groups → Clients → Roles
5. View licensing utilization, group hierarchy, connected apps

---

## Architecture Notes

### App 6 Backend
- Deno server acting as PKCE flow simulator + token proxy
- Generates code verifier and challenge on demand
- Proxies code exchange to Keycloak
- Returns decoded tokens for display
- No token storage (unlike App 4)

### App 4 Backend
- Deno server with token proxy pattern
- Stores admin tokens server-side (never exposed to browser)
- Session ID (UUID) returned to browser only
- Parallel API aggregation for analytics
- Group tree recursion for hierarchy flattening

### Frontend (Apps 6 & 4)
- Alpine.js (no build step, no bundler)
- All CSS embedded in HTML
- Responsive design (mobile-friendly)
- Real-time data updates
- Swagger-like request/response inspector

---

## Documentation Files

- 📘 [App 1 — OIDC Auth Code Flow](./.claude/docs/app1-oidc.md)
- 📘 [App 2 — OAuth2 PKCE](./.claude/docs/app2-pkce.md)
- 📘 [App 3 — SAML 2.0](./.claude/docs/app3-saml.md)
- 📘 [App 4 — Admin REST API + Analytics](./.claude/docs/app4-admin-api-enhanced.md)
- 📘 [App 5 — Group-Based RBAC](./.claude/docs/app5-groups.md)
- 📘 [**App 6 — Mobile Client PKCE**](./.claude/docs/app6-mobile-pkce.md) **← NEW**
- 📘 [Keycloak Manual Setup Guide](./.claude/docs/keycloak-setup.md)
- 📘 [Login Themes](./.claude/themes/README.md)

---

## Next Steps

### For Demo/Training
1. Start all apps with `podman-compose up --build -d`
2. Walk through each app (1-6) to show different auth patterns
3. Use App 6 for technical deep-dives on PKCE
4. Use App 4 for IT/business stakeholder demos (analytics focus)

### For Production Use
1. Implement App 4's analytics in your actual identity provider admin portal
2. Adapt App 6 PKCE flow for your mobile/native apps
3. Add security enhancements (HTTPS, HttpOnly cookies, audit logging)
4. Extend analytics with custom metrics (session duration, failed logins, etc.)
5. Integrate with compliance/reporting tools

### Customization Ideas
1. **Mobile App:** Add native iOS/Android scaffolds instead of web UI
2. **Analytics:** Add charts (Chart.js), export to CSV/PDF
3. **Audit Logging:** Track all admin API calls with timestamps/actors
4. **Compliance:** Auto-generate compliance reports for SOC2, GDPR, etc.
5. **Performance:** Add caching layer for analytics (Redis)

---

## Questions?

Refer to the individual app documentation files in `./.claude/docs/` or the Keycloak setup guide for configuration details.

---

**Last Updated:** March 24, 2026
**Keycloak Version:** 26.5.6
**Demo Apps:** 6 (OIDC, PKCE, SAML, Admin API + Analytics, Groups RBAC, Mobile PKCE)
