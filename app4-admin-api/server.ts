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
 *     GET    /api/realms                         → list all realms
 *     GET    /api/users?realm=…                  → list users (default: enterprise-demo)
 *     POST   /api/users?realm=…                  → create user + set password
 *     DELETE /api/users/:id?realm=…              → delete user
 *     GET    /api/groups?realm=…                 → list groups
 *     GET    /api/groups/:id/members?realm=…     → list group members
 *     POST   /api/explore                        → raw proxy for the API explorer
 *                                                  body: { path, method, body? }
 *
 *   Analytics (all require X-Session-Id header)
 *     GET    /api/analytics/realm-overview       → realm config + user/group/client counts
 *     GET    /api/analytics/users-by-group       → user distribution across groups
 *     GET    /api/analytics/users-timeline       → user creation timeline
 *     GET    /api/analytics/client-stats         → client usage statistics
 *     GET    /api/analytics/realm-roles          → realm roles and assignments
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
      const resp = await kcFetch(
        session,
        `/admin/realms/${realm}/users?max=100`,
      );
      return json(await resp.json(), resp.status);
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

      // Extract user ID from the Location response header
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

    // ── DELETE /api/users/:id ────────────────────────────────────────────────
    const deleteUser = path.match(/^\/api\/users\/([^/]+)$/);
    if (method === "DELETE" && deleteUser) {
      const resp = await kcFetch(
        session,
        `/admin/realms/${realm}/users/${deleteUser[1]}`,
        "DELETE",
      );
      return json({ success: resp.ok }, resp.status);
    }

    // ── GET /api/groups ──────────────────────────────────────────────────────
    if (method === "GET" && path === "/api/groups") {
      const resp = await kcFetch(session, `/admin/realms/${realm}/groups`);
      return json(await resp.json(), resp.status);
    }

    // ── GET /api/groups/:id/members ──────────────────────────────────────────
    const groupMembers = path.match(/^\/api\/groups\/([^/]+)\/members$/);
    if (method === "GET" && groupMembers) {
      const resp = await kcFetch(
        session,
        `/admin/realms/${realm}/groups/${groupMembers[1]}/members`,
      );
      return json(await resp.json(), resp.status);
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

    // ── GET /api/analytics/realm-overview ────────────────────────────────────
    // Returns realm configuration and basic stats
    if (method === "GET" && path === "/api/analytics/realm-overview") {
      try {
        const usersResp = await kcFetch(session, `/admin/realms/${realm}/users?max=1000`);
        const usersData = (await usersResp.json()) as { id: string; username: string }[];
        const groupsResp = await kcFetch(session, `/admin/realms/${realm}/groups`);
        const groupsData = (await groupsResp.json()) as unknown[];
        const clientsResp = await kcFetch(session, `/admin/realms/${realm}/clients`);
        const clientsData = (await clientsResp.json()) as unknown[];

        return json({
          realm,
          totalUsers: usersData.length,
          totalGroups: groupsData.length,
          totalClients: clientsData.length,
          timestamp: new Date().toISOString(),
        });
      } catch (e) {
        return err(`Failed to load realm overview: ${e.message}`);
      }
    }

    // ── GET /api/analytics/users-by-group ────────────────────────────────────
    // Returns user distribution across groups (for licensing/capacity planning)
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
          const membersResp = await kcFetch(session, `/admin/realms/${realm}/groups/${group.id}/members?max=1000`);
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
        return err(`Failed to load user distribution: ${e.message}`);
      }
    }

    // ── GET /api/analytics/users-timeline ────────────────────────────────────
    // Returns user creation timeline (simulated: all users created today for demo)
    if (method === "GET" && path === "/api/analytics/users-timeline") {
      try {
        const usersResp = await kcFetch(session, `/admin/realms/${realm}/users?max=1000`);
        const users = (await usersResp.json()) as { createdTimestamp: number; enabled: boolean }[];

        // Group by date (for demo, all are today)
        const timeline: { [key: string]: number } = {};
        const today = new Date().toISOString().split('T')[0];
        timeline[today] = users.filter((u) => u.enabled).length;

        return json({ timeline, total: users.length, timestamp: new Date().toISOString() });
      } catch (e) {
        return err(`Failed to load user timeline: ${e.message}`);
      }
    }

    // ── GET /api/analytics/client-stats ──────────────────────────────────────
    // Returns client usage statistics
    if (method === "GET" && path === "/api/analytics/client-stats") {
      try {
        const clientsResp = await kcFetch(session, `/admin/realms/${realm}/clients`);
        const clients = (await clientsResp.json()) as {
          id: string;
          clientId: string;
          name: string;
          enabled: boolean;
        }[];

        const stats = clients.map((c) => ({
          clientId: c.clientId,
          name: c.name || c.clientId,
          enabled: c.enabled,
          isPublic: c.clientId.includes("app") || c.clientId.includes("web"),
        }));

        return json({ clients: stats, total: clients.length, timestamp: new Date().toISOString() });
      } catch (e) {
        return err(`Failed to load client stats: ${e.message}`);
      }
    }

    // ── GET /api/analytics/realm-roles ───────────────────────────────────────
    // Returns realm roles and role assignments
    if (method === "GET" && path === "/api/analytics/realm-roles") {
      try {
        const rolesResp = await kcFetch(session, `/admin/realms/${realm}/roles`);
        const roles = (await rolesResp.json()) as { name: string; composite: boolean }[];

        return json({
          roles: roles.map((r) => ({ name: r.name, composite: r.composite })),
          total: roles.length,
          timestamp: new Date().toISOString(),
        });
      } catch (e) {
        return err(`Failed to load roles: ${e.message}`);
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
