# App 4 — Admin REST API + Analytics Dashboard

**URL:** http://localhost:3004
**Files:** `app4-admin-api/Dockerfile`, `app4-admin-api/server.ts`, `app4-admin-api/index.html`
**Backend:** Deno server with analytics API endpoints
**Frontend:** Interactive admin dashboard with 5 analytics views

---

## Overview

App 4 is an **Admin Dashboard** that demonstrates:

1. **User & Group Management** — CRUD operations via Keycloak Admin API
2. **Real-time Analytics** — User distribution, licensing metrics, group hierarchies
3. **Client Management** — Connected OAuth2/OIDC clients and their status
4. **Role Administration** — Realm roles, composite roles, assignments
5. **Server-side Token Proxy** — Admin token never exposed to browser

This app is ideal for IT administrators, compliance officers, and project managers who need visibility into user accounts, group structures, licensing usage, and connected applications.

---

## Authentication

### Login Flow

1. **Credentials:** admin-api / AdminApi1234! (pre-created in master realm)
2. **Method:** Resource Owner Password Credentials grant
3. **Target:** Keycloak **master** realm (not enterprise-demo)
4. **Token Storage:** Server-side Map<sessionId, token> — browser only holds UUID

---

## Dashboard Tabs

### Tab 1: Realm Overview
**What:** High-level snapshot of the realm

Metrics displayed:
- **Total Users** — Count of enabled user accounts
- **Total Groups** — Number of groups/organizational units
- **Connected Clients** — OAuth2/OIDC clients integrated with the realm
- **Realm Status** — Health indicator (Always "Active" for this POC)

Use case: Quick health check; monitoring at a glance

---

### Tab 2: User Analytics
**What:** User growth, licensing utilization, and quota tracking

Metrics displayed:
- **Total Users** — All active user accounts
- **Users Today** — New registrations in the current day (for trend analysis)
- **Licensing Quota** — Percentage of licensed seat capacity (default: 500 seats)
- **Utilization Level** — Warning indicator (Green <50%, Yellow 50-80%, Red >80%)

Use case: Licensing compliance, capacity planning, onboarding trends

---

### Tab 3: Groups & Licensing
**What:** User distribution across organizational structure

Metrics displayed:
- **Total Groups** — Count of all groups (including subgroups)
- **Largest Group** — Which group has the most members (for load balancing)
- **Avg Group Size** — Mean members per group
- **Group Hierarchy Tree** — Visual representation of parent/child groups with member counts at each level

Use case:
- Organizational visibility
- Identifying bottlenecks (overly large groups)
- Licensing allocation per department

Color-coded hierarchy:
- **Level 1** (blue) — Top-level groups (e.g., `/engineering`, `/sales`)
- **Level 2** (purple) — Subgroups (e.g., `/engineering/backend`)
- **Level 3** (orange) — Sub-subgroups (e.g., `/engineering/backend/infra`)

---

### Tab 4: Client Activity
**What:** Connected applications and their status

Metrics displayed:
- **Total Clients** — All registered OAuth2/OIDC clients
- **Public Clients** — Web apps, mobile clients (no client secret)
- **Active Clients** — Clients with `enabled: true`
- **Client Table** — Detailed view of each client with:
  - Client ID / Name
  - Type (Public vs. Confidential)
  - Status (Enabled / Disabled)

Use case:
- Security audits (which apps have access?)
- Deprecating old clients
- Monitoring integrated systems
- License reconciliation per client

---

### Tab 5: Roles
**What:** Realm-wide authorization roles

Metrics displayed:
- **Total Roles** — All realm-level roles
- **Composite Roles** — Roles that contain other roles (for simplifying role assignment)
- **Atomic Roles** — Single-purpose roles
- **Role Table** — All roles with type indicator

Use case:
- RBAC (Role-Based Access Control) audits
- Permission structure review
- Role consolidation opportunities

---

## Analytics API Endpoints

All endpoints require `X-Session-Id` header (set after login).

### GET /api/analytics/realm-overview
Returns realm configuration and basic counts.

Response:
```json
{
  "realm": "enterprise-demo",
  "totalUsers": 5,
  "totalGroups": 5,
  "totalClients": 5,
  "timestamp": "2026-03-24T12:00:00.000Z"
}
```

---

### GET /api/analytics/users-timeline
Returns user creation timeline (useful for growth trends).

Response:
```json
{
  "timeline": {
    "2026-03-24": 5  // date → count of new users
  },
  "total": 5,
  "timestamp": "2026-03-24T12:00:00.000Z"
}
```

**Note:** For this POC, all users show on the current date. In production, this would pull actual `createdTimestamp` values.

---

### GET /api/analytics/users-by-group
Returns user distribution across organizational groups (hierarchy with member counts).

Response:
```json
{
  "groups": [
    {
      "name": "admins",
      "path": "/admins",
      "memberCount": 1,
      "subGroups": []
    },
    {
      "name": "engineering",
      "path": "/engineering",
      "memberCount": 1,
      "subGroups": [
        {
          "name": "backend",
          "path": "/engineering/backend",
          "memberCount": 1,
          "subGroups": []
        },
        {
          "name": "frontend",
          "path": "/engineering/frontend",
          "memberCount": 1,
          "subGroups": []
        }
      ]
    }
  ],
  "timestamp": "2026-03-24T12:00:00.000Z"
}
```

---

### GET /api/analytics/client-stats
Returns client registration and status information.

Response:
```json
{
  "clients": [
    {
      "clientId": "oidc-web-app",
      "name": "OIDC Web App",
      "enabled": true,
      "isPublic": true
    },
    {
      "clientId": "api-client",
      "name": "API Client (M2M)",
      "enabled": true,
      "isPublic": false
    }
  ],
  "total": 5,
  "timestamp": "2026-03-24T12:00:00.000Z"
}
```

---

### GET /api/analytics/realm-roles
Returns all realm roles and their composition.

Response:
```json
{
  "roles": [
    { "name": "admin", "composite": false },
    { "name": "manager", "composite": false },
    { "name": "viewer", "composite": false }
  ],
  "total": 3,
  "timestamp": "2026-03-24T12:00:00.000Z"
}
```

---

## Key Features

### 1. Deno Backend Token Proxy
- Admin credentials never sent to browser
- Tokens stored server-side in memory Map
- Browser receives only sessionId (UUID)
- All Keycloak calls made server-to-server
- No CORS configuration required

### 2. Dynamic Analytics
- **Realm Overview** — Real-time counts from Keycloak
- **User Timeline** — User creation trends (day-by-day)
- **Group Hierarchy** — Recursive group structure with member counts
- **Client Stats** — Public/confidential classification
- **Role Analysis** — Composite vs. atomic roles

### 3. Responsive UI
- Tabbed interface for different analytics views
- Metric cards with key stats at a glance
- Hierarchical group visualization
- Sortable, filterable tables
- Mobile-responsive design

### 4. One-Click Refresh
- "🔄 Refresh Data" button loads all analytics in parallel
- Automatic updates on tab switch

---

## Design Patterns

### Token Management
```
Admin clicks "Login"
   ↓
POST /api/login (credentials)
   ↓
Deno → Keycloak: POST /realms/master/.../token
   ↓
Keycloak returns access_token
   ↓
Deno stores in Map<sessionId, { token, expiresAt }>
   ↓
Browser receives sessionId (UUID)
   ↓
All subsequent requests include X-Session-Id header
   ↓
Deno looks up token from sessionId
   ↓
Deno proxies Admin API calls with Bearer token
```

### Analytics Aggregation
```
Frontend: "Refresh Data" button
   ↓
Parallel Promise.all() of 5 API calls:
  - realm-overview
  - users-timeline
  - users-by-group (recursive group enrichment)
  - client-stats
  - realm-roles
   ↓
All responses loaded simultaneously
   ↓
Frontend populates 5 dashboard tabs with data
```

---

## Security Considerations

### What's Implemented
- ✅ Server-side token storage (no exposure to browser)
- ✅ Session-based access (sessionId + X-Session-Id header)
- ✅ Session expiry pruning (every 60 seconds)
- ✅ HTTPS-ready (use in production)
- ✅ Admin credentials not logged

### What to Add for Production
- 🔒 HTTPS/TLS enforcement
- 🔒 HttpOnly, Secure cookies for sessionId (not localStorage)
- 🔒 CSRF token validation on state-changing requests
- 🔒 Rate limiting on /api/login
- 🔒 Audit logging for all admin API calls
- 🔒 Multi-factor authentication for admin access
- 🔒 IP allowlisting for admin endpoints
- 🔒 Regular token rotation and refresh

---

## Troubleshooting

### Login Fails with "admin-api user not found"
- Ensure `admin-api` user exists in **master** realm (not enterprise-demo)
- Check password is `AdminApi1234!`
- Verify user has `admin` realm role

### Analytics Show No Data
- Confirm token is valid (check expiry countdown)
- Verify Keycloak is reachable at KEYCLOAK_URL
- Check browser console for API error messages
- Click "🔄 Refresh Data" again

### Session Expired
- Token lifetime is 60 seconds by default
- Click "Login" again to refresh
- To extend: Keycloak Admin → master realm → Realm Settings → Tokens → Access Token Lifespan

### Group Members Show 0
- Groups may be empty (no users assigned)
- Verify users are actually in groups: Keycloak Admin → Users → Select user → Groups tab

---

## Licensing Model Example

### Quota Calculation
```
User Count       Quota      Utilization   Status
───────────────────────────────────────────────
    0 / 500       0%        🟢 Green     Plenty of capacity
  250 / 500      50%        🟢 Green     Healthy
  400 / 500      80%        🟡 Yellow    Alert threshold
  450 / 500      90%        🔴 Red       Critical
  500 / 500     100%        🔴 Red       At capacity (manual review needed)
```

The dashboard shows:
- Current user count
- Licensing quota (default 500, configurable)
- Percentage of quota used
- Status indicator (Green/Yellow/Red)
- Largest group and average group size (for planning)

---

## Extension Ideas

### Potential Analytics to Add
1. **Login Audit Trail** — Failed login attempts, last login timestamps
2. **Token Analytics** — Issuance rate per client, refresh token usage
3. **Session Analytics** — Active sessions, average session duration
4. **Permission Matrix** — User-to-group-to-role mappings (export as CSV)
5. **Inactive Users** — Users not logged in for N days
6. **API Rate Limits** — Keycloak Admin API call frequency
7. **Client Integrations** — Which clients accessed which realms today
8. **Compliance Reports** — Automated reports for audits (GDPR, SOC2, etc.)

### Potential UI Enhancements
1. Date range filtering (not just today)
2. Export analytics to CSV/PDF
3. Real-time charts (Chart.js integration)
4. User search/filter
5. Bulk user import from CSV
6. Group membership bulk edit
7. Role assignment matrix UI
8. Client API explorer with OAuth2 flow simulator

---

## Related Documentation

- See [App 1 — OIDC](./app1-oidc.md) for authorization code flow
- See [App 2 — PKCE](./app2-pkce.md) for mobile-friendly flow
- See [App 5 — Groups](./app5-groups.md) for group-based RBAC
- See [Keycloak Setup](./keycloak-setup.md) for realm configuration
