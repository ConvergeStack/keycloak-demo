/**
 * App 4 — Admin REST API Demo
 * Deno HTTP server that proxies Keycloak Admin API calls server-side.
 *
 * The admin token is obtained here and stored in memory keyed by a
 * session ID. The browser never receives the raw token — it only
 * holds the session ID (in sessionStorage).
 *
 * Routes
 * ──────
 *   Static
 *     GET  /            → index.html
 *     GET  /style.css   → style.css
 *
 *   Auth
 *     POST /api/login   → authenticate against Keycloak master realm
 *                         body: { username, password }
 *                         returns: { sessionId, tokenInfo }
 *
 *   Admin API (all require X-Session-Id header)
 *     GET    /api/realms                              → list all realms
 *     GET    /api/users?realm=…&search=…&first=…&max=… → list users (paginated, searchable)
 *     POST   /api/users?realm=…                       → create user + set password
 *     GET    /api/users/:id?realm=…                   → get single user detail
 *     PUT    /api/users/:id?realm=…                   → update user (enable/disable, etc.)
 *     DELETE /api/users/:id?realm=…                   → delete user
 *     GET    /api/users/:id/sessions?realm=…          → list active sessions for a user
 *     DELETE /api/users/:id/sessions?realm=…          → kill all sessions for a user
 *     DELETE /api/users/:id/sessions/:sessionId?realm=… → kill a single session
 *     GET    /api/users/:id/groups?realm=…            → list groups a user belongs to
 *     PUT    /api/users/:id/groups/:groupId?realm=…   → add user to group
 *     DELETE /api/users/:id/groups/:groupId?realm=…   → remove user from group
 *     GET    /api/users/:id/roles?realm=…             → list realm roles for a user
 *     POST   /api/users/:id/reset-password?realm=…    → set a temporary password
 *     POST   /api/users/:id/send-verify-email?realm=… → send verification email
 *     POST   /api/users/:id/send-required-action?realm=… → send required action email
 *     DELETE /api/users/:id/brute-force?realm=…       → unlock brute-force locked user
 *     GET    /api/groups?realm=…                      → list groups (with member counts)
 *     GET    /api/groups/:id/members?realm=…          → list group members
 *     GET    /api/roles?realm=…                       → list realm roles with user assignments
 *     GET    /api/roles/:name/users?realm=…           → list users holding a role
 *     POST   /api/explore                             → raw proxy for the API explorer
 *                                                       body: { path, method, body? }
 *
 *   Analytics (all require X-Session-Id header)
 *     GET    /api/analytics/realm-overview       → realm config + user/group/client counts
 *     GET    /api/analytics/users-by-group       → user distribution across groups
 *     GET    /api/analytics/users-timeline       → user creation timeline
 *     GET    /api/analytics/client-stats         → client usage statistics
 *     GET    /api/analytics/realm-roles          → realm roles and assignments
 *     GET    /api/analytics/dashboard            → dashboard stats (locked, pending, sessions, never-logged-in)
 */

const KEYCLOAK_URL = Deno.env.get("KEYCLOAK_URL") ?? "http://keycloak:8080";
const PORT = 3004;

// ── Session store ─────────────────────────────────────────────────────────────

interface Session {
  token: string;
  expiresAt: number; // epoch ms
  tokenInfo: {
    sub: string;
    username: string;
    roles: string[];
    expiresAt: string; // ISO string for the UI
    expiresInSecs: number;
  };
}

const sessions = new Map<string, Session>();

// Prune expired sessions every minute
setInterval(() => {
  const now = Date.now();
  for (const [id, s] of sessions) {
    if (s.expiresAt < now) sessions.delete(id);
  }
}, 60_000);

function getSession(req: Request): Session | null {
  const id = req.headers.get("X-Session-Id") ?? "";
  const s = sessions.get(id);
  if (!s || s.expiresAt < Date.now()) {
    sessions.delete(id);
    return null;
  }
  return s;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// HTTP 204 No Content must have no body. Use this for successful DELETE/PUT
// operations that Keycloak answers with 204.
function noContent(): Response {
  return new Response(null, { status: 204 });
}

// Wrap Keycloak's success/failure into a JSON { success } response.
// Keycloak uses 204 for successful DELETEs/PUTs — we always return 200 with
// a JSON body so the browser can parse it uniformly.
function kcSuccess(resp: Response): Response {
  if (resp.ok) return json({ success: true });
  return json({ success: false, status: resp.status }, 400);
}

function err(message: string, status = 400): Response {
  return json({ error: message }, status);
}

function decodeJwtPayload(token: string): Record<string, unknown> {
  const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(atob(part));
}

async function serveFile(path: string, contentType: string): Promise<Response> {
  try {
    const bytes = await Deno.readFile(path);
    return new Response(bytes, { headers: { "Content-Type": contentType } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}

// Forward a request to Keycloak and return the raw Response.
async function kcFetch(
  session: Session,
  kcPath: string,
  method = "GET",
  body?: string,
): Promise<Response> {
  const headers: HeadersInit = {
    Authorization: `Bearer ${session.token}`,
    "Content-Type": "application/json",
  };
  const opts: RequestInit = { method, headers };
  if (body && method !== "GET") opts.body = body;
  return await fetch(`${KEYCLOAK_URL}${kcPath}`, opts);
}

// ── Request handler ───────────────────────────────────────────────────────────

async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const { pathname: path, searchParams } = url;
  const method = req.method;
  const realm = searchParams.get("realm") ?? "enterprise-demo";

  try {
    // ── Static ──────────────────────────────────────────────────────────────
    if (method === "GET" && path === "/") {
      return await serveFile("./index.html", "text/html; charset=utf-8");
    }
    if (method === "GET" && path === "/style.css") {
      return await serveFile("./style.css", "text/css");
    }
    if (method === "GET" && path === "/shared.css") {
      return await serveFile("./shared.css", "text/css");
    }
    // Inner pages
    const innerPages = ["/dashboard.html", "/users.html", "/groups.html", "/roles.html", "/analytics.html", "/explorer.html"];
    if (method === "GET" && innerPages.includes(path)) {
      return await serveFile(`.${path}`, "text/html; charset=utf-8");
    }

    // ── POST /api/login ──────────────────────────────────────────────────────
    if (method === "POST" && path === "/api/login") {
      const body = await req.json().catch(() => null) as
        | { username?: string; password?: string }
        | null;
      if (!body?.username || !body?.password) {
        return err("username and password are required");
      }

      const params = new URLSearchParams({
        grant_type: "password",
        client_id: "admin-cli",
        username: body.username,
        password: body.password,
      });

      const kcResp = await fetch(
        `${KEYCLOAK_URL}/realms/master/protocol/openid-connect/token`,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: params,
        },
      );

      if (!kcResp.ok) {
        const text = await kcResp.text();
        return err(`Keycloak authentication failed: ${text}`, 401);
      }

      const data = await kcResp.json() as {
        access_token: string;
        expires_in: number;
      };
      const payload = decodeJwtPayload(data.access_token);
      const expiresAt = Date.now() + data.expires_in * 1000;
      const sessionId = crypto.randomUUID();

      const tokenInfo = {
        sub: payload.sub as string,
        username: payload.preferred_username as string,
        roles: (payload.realm_access as { roles?: string[] })?.roles ?? [],
        expiresAt: new Date(expiresAt).toISOString(),
        expiresInSecs: data.expires_in,
      };

      sessions.set(sessionId, { token: data.access_token, expiresAt, tokenInfo });
      return json({ sessionId, tokenInfo });
    }

    // ── All other /api/* routes need a valid session ─────────────────────────
    if (!path.startsWith("/api/")) {
      return new Response("Not found", { status: 404 });
    }

    const session = getSession(req);
    if (!session) {
      return err("Session not found or expired. Please log in again.", 401);
    }

    // ── GET /api/realms ──────────────────────────────────────────────────────
    if (method === "GET" && path === "/api/realms") {
      const resp = await kcFetch(session, "/admin/realms");
      return json(await resp.json(), resp.status);
    }

    // ── GET /api/users ───────────────────────────────────────────────────────
    if (method === "GET" && path === "/api/users") {
      const search = searchParams.get("search") ?? "";
      const first = searchParams.get("first") ?? "0";
      const max = searchParams.get("max") ?? "50";
      const searchParam = search ? `&search=${encodeURIComponent(search)}` : "";
      const resp = await kcFetch(
        session,
        `/admin/realms/${realm}/users?first=${first}&max=${max}${searchParam}`,
      );
      const users = await resp.json() as {
        id: string;
        username: string;
        enabled: boolean;
        emailVerified?: boolean;
        requiredActions?: string[];
        federationLink?: string;
      }[];

      // Enrich each user with brute-force status
      const enriched = await Promise.all(users.map(async (u) => {
        let bruteForced = false;
        try {
          const bfResp = await kcFetch(session, `/admin/realms/${realm}/attack-detection/brute-force/users/${u.id}`);
          if (bfResp.ok) {
            const bfData = await bfResp.json() as { disabled?: boolean };
            bruteForced = bfData.disabled === true;
          }
        } catch { /* ignore — brute-force API may not be configured */ }
        return { ...u, bruteForced };
      }));

      return json(enriched, resp.status);
    }

    // ── POST /api/users ──────────────────────────────────────────────────────
    if (method === "POST" && path === "/api/users") {
      const body = await req.json() as {
        username: string;
        email: string;
        firstName: string;
        lastName: string;
        password?: string;
      };

      const createResp = await kcFetch(
        session,
        `/admin/realms/${realm}/users`,
        "POST",
        JSON.stringify({
          username: body.username,
          email: body.email,
          firstName: body.firstName,
          lastName: body.lastName,
          enabled: true,
          emailVerified: true,
        }),
      );

      if (!createResp.ok) {
        const text = await createResp.text();
        return err(`Failed to create user: ${text}`, createResp.status);
      }

      const location = createResp.headers.get("Location") ?? "";
      const userId = location.split("/").pop();

      if (userId && body.password) {
        await kcFetch(
          session,
          `/admin/realms/${realm}/users/${userId}/reset-password`,
          "PUT",
          JSON.stringify({ type: "password", value: body.password, temporary: false }),
        );
      }

      return json({ success: true, userId });
    }

    // ── Route segment helpers ────────────────────────────────────────────────
    // Match /api/users/:id  (no trailing segments)
    const userIdMatch = path.match(/^\/api\/users\/([^/]+)$/);
    // Match /api/users/:id/:action  (one trailing segment)
    const userActionMatch = path.match(/^\/api\/users\/([^/]+)\/([^/]+)$/);
    // Match /api/users/:id/sessions/:sessionId
    const userSessionMatch = path.match(/^\/api\/users\/([^/]+)\/sessions\/([^/]+)$/);
    // Match /api/users/:id/groups/:groupId
    const userGroupMatch = path.match(/^\/api\/users\/([^/]+)\/groups\/([^/]+)$/);
    // Match /api/groups/:id  (no trailing segments)
    const groupIdMatch = path.match(/^\/api\/groups\/([^/]+)$/);
    // Match /api/groups/:id/members
    const groupMembersMatch = path.match(/^\/api\/groups\/([^/]+)\/members$/);
    // Match /api/roles/:name/users
    const roleUsersMatch = path.match(/^\/api\/roles\/([^/]+)\/users$/);

    // ── GET /api/users/:id ───────────────────────────────────────────────────
    if (method === "GET" && userIdMatch) {
      const userId = userIdMatch[1];
      const resp = await kcFetch(session, `/admin/realms/${realm}/users/${userId}`);
      if (!resp.ok) return err("User not found", resp.status);

      const user = await resp.json() as Record<string, unknown>;

      // Brute-force status
      let bruteForced = false;
      try {
        const bfResp = await kcFetch(session, `/admin/realms/${realm}/attack-detection/brute-force/users/${userId}`);
        if (bfResp.ok) {
          const bfData = await bfResp.json() as { disabled?: boolean };
          bruteForced = bfData.disabled === true;
        }
      } catch { /* ignore */ }

      return json({ ...user, bruteForced });
    }

    // ── PUT /api/users/:id ───────────────────────────────────────────────────
    if (method === "PUT" && userIdMatch) {
      const userId = userIdMatch[1];
      const body = await req.json();
      const resp = await kcFetch(
        session,
        `/admin/realms/${realm}/users/${userId}`,
        "PUT",
        JSON.stringify(body),
      );
      // Keycloak returns 204 on success — always respond with 200 + JSON body
      return kcSuccess(resp);
    }

    // ── DELETE /api/users/:id ────────────────────────────────────────────────
    if (method === "DELETE" && userIdMatch) {
      const resp = await kcFetch(
        session,
        `/admin/realms/${realm}/users/${userIdMatch[1]}`,
        "DELETE",
      );
      return kcSuccess(resp);
    }

    // ── GET /api/users/:id/sessions ──────────────────────────────────────────
    if (method === "GET" && userActionMatch && userActionMatch[2] === "sessions") {
      const userId = userActionMatch[1];
      const resp = await kcFetch(session, `/admin/realms/${realm}/users/${userId}/sessions`);
      return json(await resp.json(), resp.status);
    }

    // ── DELETE /api/users/:id/sessions (kill all) ────────────────────────────
    if (method === "DELETE" && userActionMatch && userActionMatch[2] === "sessions") {
      const userId = userActionMatch[1];
      const resp = await kcFetch(
        session,
        `/admin/realms/${realm}/users/${userId}/logout`,
        "POST",
      );
      // Treat 404 as success — session may already be expired
      return json({ success: true });
    }

    // ── DELETE /api/users/:id/sessions/:sessionId (kill one) ────────────────
    if (method === "DELETE" && userSessionMatch) {
      const targetSessionId = userSessionMatch[2];
      const resp = await kcFetch(
        session,
        `/admin/realms/${realm}/sessions/${targetSessionId}`,
        "DELETE",
      );
      // Treat 404 as success — session may have expired naturally already
      return json({ success: true });
    }

    // ── GET /api/users/:id/groups ────────────────────────────────────────────
    if (method === "GET" && userActionMatch && userActionMatch[2] === "groups") {
      const userId = userActionMatch[1];
      const resp = await kcFetch(session, `/admin/realms/${realm}/users/${userId}/groups`);
      return json(await resp.json(), resp.status);
    }

    // ── PUT /api/users/:id/groups/:groupId ───────────────────────────────────
    if (method === "PUT" && userGroupMatch) {
      const [, userId, groupId] = userGroupMatch;
      const resp = await kcFetch(
        session,
        `/admin/realms/${realm}/users/${userId}/groups/${groupId}`,
        "PUT",
      );
      return kcSuccess(resp);
    }

    // ── DELETE /api/users/:id/groups/:groupId ────────────────────────────────
    if (method === "DELETE" && userGroupMatch) {
      const [, userId, groupId] = userGroupMatch;
      const resp = await kcFetch(
        session,
        `/admin/realms/${realm}/users/${userId}/groups/${groupId}`,
        "DELETE",
      );
      return kcSuccess(resp);
    }

    // ── GET /api/users/:id/roles ─────────────────────────────────────────────
    if (method === "GET" && userActionMatch && userActionMatch[2] === "roles") {
      const userId = userActionMatch[1];
      const resp = await kcFetch(
        session,
        `/admin/realms/${realm}/users/${userId}/role-mappings/realm`,
      );
      return json(await resp.json(), resp.status);
    }

    // ── POST /api/users/:id/reset-password ───────────────────────────────────
    if (method === "POST" && userActionMatch && userActionMatch[2] === "reset-password") {
      const userId = userActionMatch[1];
      const body = await req.json() as { password: string; temporary?: boolean };
      const resp = await kcFetch(
        session,
        `/admin/realms/${realm}/users/${userId}/reset-password`,
        "PUT",
        JSON.stringify({ type: "password", value: body.password, temporary: body.temporary ?? true }),
      );
      return kcSuccess(resp);
    }

    // ── POST /api/users/:id/send-verify-email ────────────────────────────────
    if (method === "POST" && userActionMatch && userActionMatch[2] === "send-verify-email") {
      const userId = userActionMatch[1];
      const resp = await kcFetch(
        session,
        `/admin/realms/${realm}/users/${userId}/send-verify-email`,
        "PUT",
      );
      return kcSuccess(resp);
    }

    // ── POST /api/users/:id/send-required-action ─────────────────────────────
    if (method === "POST" && userActionMatch && userActionMatch[2] === "send-required-action") {
      const userId = userActionMatch[1];
      const body = await req.json() as { actions: string[] };
      const resp = await kcFetch(
        session,
        `/admin/realms/${realm}/users/${userId}/execute-actions-email`,
        "PUT",
        JSON.stringify(body.actions),
      );
      return kcSuccess(resp);
    }

    // ── DELETE /api/users/:id/brute-force ────────────────────────────────────
    if (method === "DELETE" && userActionMatch && userActionMatch[2] === "brute-force") {
      const userId = userActionMatch[1];
      const resp = await kcFetch(
        session,
        `/admin/realms/${realm}/attack-detection/brute-force/users/${userId}`,
        "DELETE",
      );
      return kcSuccess(resp);
    }

    // ── GET /api/groups ──────────────────────────────────────────────────────
    if (method === "GET" && path === "/api/groups") {
      const resp = await kcFetch(session, `/admin/realms/${realm}/groups`);
      const groups = await resp.json() as { id: string; name: string; path: string; subGroups?: unknown[] }[];

      // Enrich with member counts
      const enriched = await Promise.all(groups.map(async (g) => {
        const membersResp = await kcFetch(session, `/admin/realms/${realm}/groups/${g.id}/members?max=1000`);
        const members = membersResp.ok ? await membersResp.json() as unknown[] : [];
        return { ...g, memberCount: members.length };
      }));

      return json(enriched, resp.status);
    }

    // ── GET /api/groups/:id ──────────────────────────────────────────────────
    if (method === "GET" && groupIdMatch) {
      const resp = await kcFetch(session, `/admin/realms/${realm}/groups/${groupIdMatch[1]}`);
      return json(await resp.json(), resp.status);
    }

    // ── GET /api/groups/:id/members ──────────────────────────────────────────
    if (method === "GET" && groupMembersMatch) {
      const resp = await kcFetch(
        session,
        `/admin/realms/${realm}/groups/${groupMembersMatch[1]}/members`,
      );
      return json(await resp.json(), resp.status);
    }

    // ── GET /api/roles ───────────────────────────────────────────────────────
    if (method === "GET" && path === "/api/roles") {
      const rolesResp = await kcFetch(session, `/admin/realms/${realm}/roles`);
      const roles = await rolesResp.json() as { id: string; name: string; composite: boolean; description?: string }[];
      return json(roles, rolesResp.status);
    }

    // ── GET /api/roles/:name/users ───────────────────────────────────────────
    if (method === "GET" && roleUsersMatch) {
      const roleName = decodeURIComponent(roleUsersMatch[1]);
      const resp = await kcFetch(
        session,
        `/admin/realms/${realm}/roles/${encodeURIComponent(roleName)}/users?max=100`,
      );
      return json(await resp.json(), resp.status);
    }

    // ── GET /api/users/export ────────────────────────────────────────────────
    // Accept both /api/users/export and /api/users/export?realm=...
    if (method === "GET" && (path === "/api/users/export" || path.startsWith("/api/users/export?"))) {
      try {
        const usersResp = await kcFetch(session, `/admin/realms/${realm}/users?max=1000`);
        if (!usersResp.ok) return err(`Failed to fetch users: HTTP ${usersResp.status}`, usersResp.status);

        const users = (await usersResp.json()) as {
          id: string;
          username: string;
          email?: string;
          firstName?: string;
          lastName?: string;
          enabled: boolean;
          emailVerified?: boolean;
          attributes?: Record<string, string[]>;
          requiredActions?: string[];
          federationLink?: string;
        }[];

        // For each user, fetch their groups and realm roles in parallel
        const enriched = await Promise.all(users.map(async (u) => {
          const [groupsResp, rolesResp] = await Promise.all([
            kcFetch(session, `/admin/realms/${realm}/users/${u.id}/groups`),
            kcFetch(session, `/admin/realms/${realm}/users/${u.id}/role-mappings/realm`),
          ]);
          const groups = groupsResp.ok
            ? (await groupsResp.json() as { path: string }[]).map(g => g.path)
            : [];
          const roles = rolesResp.ok
            ? (await rolesResp.json() as { name: string }[]).map(r => r.name)
            : [];
          return {
            username: u.username,
            email: u.email ?? "",
            firstName: u.firstName ?? "",
            lastName: u.lastName ?? "",
            enabled: u.enabled,
            emailVerified: u.emailVerified ?? false,
            attributes: u.attributes ?? {},
            requiredActions: u.requiredActions ?? [],
            federationLink: u.federationLink ?? null,
            groups,
            roles,
            // password intentionally omitted — not available from Keycloak
          };
        }));

        const filename = `keycloak-users-${realm}-${new Date().toISOString().slice(0,10)}.json`;
        return new Response(JSON.stringify(enriched, null, 2), {
          headers: {
            "Content-Type": "application/json",
            "Content-Disposition": `attachment; filename="${filename}"`,
          },
        });
      } catch (e) {
        return err(`Export failed: ${(e as Error).message}`);
      }
    }

    // ── POST /api/users/import ───────────────────────────────────────────────
    // Accept both /api/users/import and /api/users/import?realm=...
    if (method === "POST" && (path === "/api/users/import" || path.startsWith("/api/users/import?"))) {
      try {
        const body = await req.json() as {
          users: {
            username: string;
            email?: string;
            firstName?: string;
            lastName?: string;
            enabled?: boolean;
            emailVerified?: boolean;
            password?: string;
            attributes?: Record<string, string[]>;
            groups?: string[];
          }[];
          overwrite?: boolean; // if true, update existing users instead of skipping
        };

        if (!Array.isArray(body.users) || body.users.length === 0) {
          return err("Request body must be { users: [...], overwrite?: boolean }");
        }

        const overwrite = body.overwrite === true;
        let created = 0;
        let skipped = 0;
        const errors: { username: string; error: string }[] = [];

        // Fetch all groups once so we can resolve path → id
        const groupsResp = await kcFetch(session, `/admin/realms/${realm}/groups?max=1000`);
        type KcGroup = { id: string; name: string; path: string; subGroups?: KcGroup[] };
        const allGroups: KcGroup[] = groupsResp.ok ? await groupsResp.json() as KcGroup[] : [];
        function flattenGroups(gs: KcGroup[]): KcGroup[] {
          return gs.flatMap(g => [g, ...flattenGroups(g.subGroups ?? [])]);
        }
        const groupMap = new Map<string, string>( // path → id
          flattenGroups(allGroups).map(g => [g.path, g.id]),
        );

        for (const u of body.users) {
          if (!u.username) {
            errors.push({ username: "(missing)", error: "username is required" });
            continue;
          }
          try {
            // Check if user already exists
            const existingResp = await kcFetch(
              session,
              `/admin/realms/${realm}/users?username=${encodeURIComponent(u.username)}&exact=true&max=1`,
            );
            const existing = existingResp.ok ? await existingResp.json() as { id: string }[] : [];

            let userId: string;

            if (existing.length > 0) {
              if (!overwrite) {
                skipped++;
                continue;
              }
              // Update existing user
              userId = existing[0].id;
              await kcFetch(
                session,
                `/admin/realms/${realm}/users/${userId}`,
                "PUT",
                JSON.stringify({
                  username: u.username,
                  email: u.email ?? "",
                  firstName: u.firstName ?? "",
                  lastName: u.lastName ?? "",
                  enabled: u.enabled ?? true,
                  emailVerified: u.emailVerified ?? true,
                  attributes: u.attributes ?? {},
                }),
              );
            } else {
              // Create new user
              const createResp = await kcFetch(
                session,
                `/admin/realms/${realm}/users`,
                "POST",
                JSON.stringify({
                  username: u.username,
                  email: u.email ?? "",
                  firstName: u.firstName ?? "",
                  lastName: u.lastName ?? "",
                  enabled: u.enabled ?? true,
                  emailVerified: u.emailVerified ?? true,
                  attributes: u.attributes ?? {},
                }),
              );
              if (!createResp.ok) {
                const text = await createResp.text();
                errors.push({ username: u.username, error: `Create failed: ${text}` });
                continue;
              }
              const location = createResp.headers.get("Location") ?? "";
              userId = location.split("/").pop() ?? "";
              created++;
            }

            if (!userId) {
              errors.push({ username: u.username, error: "Could not determine user ID after create" });
              continue;
            }

            // Set password if provided
            if (u.password) {
              await kcFetch(
                session,
                `/admin/realms/${realm}/users/${userId}/reset-password`,
                "PUT",
                JSON.stringify({ type: "password", value: u.password, temporary: false }),
              );
            }

            // Assign groups if provided
            if (u.groups && u.groups.length > 0) {
              for (const groupPath of u.groups) {
                const groupId = groupMap.get(groupPath);
                if (groupId) {
                  await kcFetch(
                    session,
                    `/admin/realms/${realm}/users/${userId}/groups/${groupId}`,
                    "PUT",
                  );
                } else {
                  errors.push({ username: u.username, error: `Group not found: ${groupPath}` });
                }
              }
            }
          } catch (e) {
            errors.push({ username: u.username, error: (e as Error).message });
          }
        }

        return json({
          total: body.users.length,
          created,
          skipped,
          updated: overwrite ? body.users.length - created - skipped - errors.length : 0,
          errors,
        });
      } catch (e) {
        return err(`Import failed: ${(e as Error).message}`);
      }
    }

    // ── POST /api/explore (raw proxy) ────────────────────────────────────────
    if (method === "POST" && path === "/api/explore") {
      const { path: kcPath, method: kcMethod, body: kcBody } = await req.json() as {
        path: string;
        method: string;
        body?: string;
      };

      const resp = await kcFetch(session, kcPath, kcMethod, kcBody);
      const text = await resp.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }

      return json({
        status: resp.status,
        statusText: resp.statusText,
        body: typeof parsed === "object"
          ? JSON.stringify(parsed, null, 2)
          : parsed,
      });
    }

    // ── GET /api/analytics/dashboard ─────────────────────────────────────────
    // Returns headline stats for the dashboard: locked users, pending actions,
    // users who have never logged in, and active session count.
    if (method === "GET" && path === "/api/analytics/dashboard") {
      try {
        const [usersResp, sessionsResp] = await Promise.all([
          kcFetch(session, `/admin/realms/${realm}/users?max=1000`),
          kcFetch(session, `/admin/realms/${realm}/sessions/stats`),
        ]);

        const users = (await usersResp.json()) as {
          id: string;
          enabled: boolean;
          requiredActions?: string[];
          notBefore?: number;
        }[];

        let activeSessions = 0;
        if (sessionsResp.ok) {
          const statsData = await sessionsResp.json() as { active?: number }[] | { active?: number };
          if (Array.isArray(statsData)) {
            activeSessions = statsData.reduce((sum, s) => sum + (s.active ?? 0), 0);
          } else {
            activeSessions = statsData.active ?? 0;
          }
        }

        // Count users with pending required actions
        const pendingActionsCount = users.filter(
          (u) => u.requiredActions && u.requiredActions.length > 0,
        ).length;

        // Count disabled users
        const disabledCount = users.filter((u) => !u.enabled).length;

        // Count brute-force locked users via the attack detection API
        let lockedCount = 0;
        await Promise.all(
          users.map(async (u) => {
            try {
              const bfResp = await kcFetch(
                session,
                `/admin/realms/${realm}/attack-detection/brute-force/users/${u.id}`,
              );
              if (bfResp.ok) {
                const bfData = await bfResp.json() as { disabled?: boolean };
                if (bfData.disabled) lockedCount++;
              }
            } catch { /* ignore */ }
          }),
        );

        // Users who have never logged in: notBefore === 0 and no active session
        // Keycloak doesn't expose "last login" directly in the users list endpoint,
        // so we approximate with notBefore timestamp being absent/zero.
        const neverLoggedInCount = users.filter((u) => !u.notBefore || u.notBefore === 0).length;

        return json({
          totalUsers: users.length,
          disabledCount,
          lockedCount,
          pendingActionsCount,
          neverLoggedInCount,
          activeSessions,
          timestamp: new Date().toISOString(),
        });
      } catch (e) {
        return err(`Failed to load dashboard stats: ${(e as Error).message}`);
      }
    }

    // ── GET /api/analytics/realm-overview ────────────────────────────────────
    if (method === "GET" && path === "/api/analytics/realm-overview") {
      try {
        const [usersResp, groupsResp, clientsResp] = await Promise.all([
          kcFetch(session, `/admin/realms/${realm}/users?max=1000`),
          kcFetch(session, `/admin/realms/${realm}/groups`),
          kcFetch(session, `/admin/realms/${realm}/clients`),
        ]);
        const usersData = (await usersResp.json()) as { id: string }[];
        const groupsData = (await groupsResp.json()) as unknown[];
        const clientsData = (await clientsResp.json()) as unknown[];

        return json({
          realm,
          totalUsers: usersData.length,
          totalGroups: groupsData.length,
          totalClients: clientsData.length,
          timestamp: new Date().toISOString(),
        });
      } catch (e) {
        return err(`Failed to load realm overview: ${(e as Error).message}`);
      }
    }

    // ── GET /api/analytics/users-by-group ────────────────────────────────────
    if (method === "GET" && path === "/api/analytics/users-by-group") {
      try {
        const groupsResp = await kcFetch(session, `/admin/realms/${realm}/groups`);
        const groups = (await groupsResp.json()) as {
          id: string;
          name: string;
          path: string;
          subGroups?: unknown[];
        }[];

        interface GroupData {
          name: string;
          path: string;
          memberCount: number;
          subGroups: GroupData[];
        }

        async function enrichGroup(group: typeof groups[0]): Promise<GroupData> {
          const membersResp = await kcFetch(
            session,
            `/admin/realms/${realm}/groups/${group.id}/members?max=1000`,
          );
          const members = (await membersResp.json()) as unknown[];
          return {
            name: group.name,
            path: group.path,
            memberCount: members.length,
            subGroups: group.subGroups
              ? await Promise.all(group.subGroups.map((sg: unknown) => enrichGroup(sg as typeof groups[0])))
              : [],
          };
        }

        const enrichedGroups = await Promise.all(groups.map((g) => enrichGroup(g)));
        return json({ groups: enrichedGroups, timestamp: new Date().toISOString() });
      } catch (e) {
        return err(`Failed to load user distribution: ${(e as Error).message}`);
      }
    }

    // ── GET /api/analytics/users-timeline ────────────────────────────────────
    if (method === "GET" && path === "/api/analytics/users-timeline") {
      try {
        const usersResp = await kcFetch(session, `/admin/realms/${realm}/users?max=1000`);
        const users = (await usersResp.json()) as { createdTimestamp: number; enabled: boolean }[];

        const timeline: Record<string, number> = {};
        const today = new Date().toISOString().split("T")[0];
        timeline[today] = users.filter((u) => u.enabled).length;

        return json({ timeline, total: users.length, timestamp: new Date().toISOString() });
      } catch (e) {
        return err(`Failed to load user timeline: ${(e as Error).message}`);
      }
    }

    // ── GET /api/analytics/client-stats ──────────────────────────────────────
    if (method === "GET" && path === "/api/analytics/client-stats") {
      try {
        const clientsResp = await kcFetch(session, `/admin/realms/${realm}/clients`);
        const clients = (await clientsResp.json()) as {
          id: string;
          clientId: string;
          name: string;
          enabled: boolean;
          publicClient?: boolean;
          serviceAccountsEnabled?: boolean;
          protocol?: string;
        }[];

        const stats = clients.map((c) => ({
          clientId: c.clientId,
          name: c.name || c.clientId,
          enabled: c.enabled,
          protocol: c.protocol ?? "openid-connect",
          isPublic: c.publicClient === true,
          hasServiceAccount: c.serviceAccountsEnabled === true,
        }));

        return json({ clients: stats, total: clients.length, timestamp: new Date().toISOString() });
      } catch (e) {
        return err(`Failed to load client stats: ${(e as Error).message}`);
      }
    }

    // ── GET /api/analytics/realm-roles ───────────────────────────────────────
    if (method === "GET" && path === "/api/analytics/realm-roles") {
      try {
        const rolesResp = await kcFetch(session, `/admin/realms/${realm}/roles`);
        const roles = (await rolesResp.json()) as {
          name: string;
          composite: boolean;
          description?: string;
        }[];

        return json({
          roles: roles.map((r) => ({
            name: r.name,
            composite: r.composite,
            description: r.description ?? "",
          })),
          total: roles.length,
          timestamp: new Date().toISOString(),
        });
      } catch (e) {
        return err(`Failed to load roles: ${(e as Error).message}`);
      }
    }

    return new Response("Not found", { status: 404 });
  } catch (e) {
    console.error("Handler error:", e);
    return err("Internal server error", 500);
  }
}

console.log(`App 4 — Admin API server listening on :${PORT}`);
console.log(`Keycloak URL: ${KEYCLOAK_URL}`);
Deno.serve({ port: PORT }, handler);
