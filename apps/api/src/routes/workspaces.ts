import { Hono } from "hono";
import type { AppEnv } from "../auth/session.js";
import { requireUser } from "../auth/session.js";
import type { DbContext } from "../db/index.js";
import { conflict, forbidden, notFound } from "../errors.js";
import {
  assertOnlyKeys,
  parseEmail,
  parseName,
  readJsonObject,
} from "../validation.js";
import { type ProjectRow, type Role, requireMembership } from "./access.js";

type WorkspaceRow = { id: string; name: string; role: Role; createdAt: Date };

export function workspaceRoutes(ctx: Pick<DbContext, "sql" | "db">) {
  const { sql } = ctx;
  const r = new Hono<AppEnv>();
  const auth = requireUser(sql);

  r.get("/workspaces", auth, async (c) => {
    const user = c.get("user");
    const workspaces = await sql<WorkspaceRow[]>`
      SELECT w.id, w.name, m.role, w.created_at AS "createdAt"
      FROM workspaces w
      JOIN workspace_members m ON m.workspace_id = w.id
      WHERE m.user_id = ${user.id}
      ORDER BY w.created_at ASC, w.id ASC
    `;
    return c.json({ workspaces });
  });

  r.post("/workspaces", auth, async (c) => {
    const user = c.get("user");
    const body = await readJsonObject(c);
    assertOnlyKeys(body, ["name"]);
    const name = parseName(body.name);
    const workspace = await sql.begin(async (tx) => {
      const [ws] = await tx<{ id: string; name: string; createdAt: Date }[]>`
        INSERT INTO workspaces (name) VALUES (${name})
        RETURNING id, name, created_at AS "createdAt"
      `;
      if (!ws) throw new Error("workspace insert returned no row");
      await tx`
        INSERT INTO workspace_members (workspace_id, user_id, role)
        VALUES (${ws.id}, ${user.id}, 'owner')
      `;
      return ws;
    });
    return c.json(
      {
        workspace: {
          id: workspace.id,
          name: workspace.name,
          role: "owner" as const,
          createdAt: workspace.createdAt,
        },
      },
      201,
    );
  });

  r.get("/workspaces/:workspaceId", auth, async (c) => {
    const user = c.get("user");
    const workspaceId = c.req.param("workspaceId");
    await requireMembership(sql, workspaceId, user.id);
    const [workspace] = await sql<WorkspaceRow[]>`
      SELECT w.id, w.name, m.role, w.created_at AS "createdAt"
      FROM workspaces w
      JOIN workspace_members m
        ON m.workspace_id = w.id AND m.user_id = ${user.id}
      WHERE w.id = ${workspaceId}
    `;
    if (!workspace) throw notFound();
    return c.json({ workspace });
  });

  r.get("/workspaces/:workspaceId/members", auth, async (c) => {
    const user = c.get("user");
    const workspaceId = c.req.param("workspaceId");
    await requireMembership(sql, workspaceId, user.id);
    const members = await sql<{ userId: string; email: string; role: Role }[]>`
      SELECT m.user_id AS "userId", u.email, m.role
      FROM workspace_members m
      JOIN users u ON u.id = m.user_id
      WHERE m.workspace_id = ${workspaceId}
      ORDER BY m.created_at ASC, u.email ASC
    `;
    return c.json({ members });
  });

  // Order: 401 -> workspace 404 -> 403 -> 400 -> user 404 -> 409.
  r.post("/workspaces/:workspaceId/members", auth, async (c) => {
    const user = c.get("user");
    const workspaceId = c.req.param("workspaceId");
    const { role } = await requireMembership(sql, workspaceId, user.id);
    if (role !== "owner") throw forbidden("Only owners can add members");
    const body = await readJsonObject(c);
    assertOnlyKeys(body, ["email"]);
    const email = parseEmail(body.email);
    const [target] = await sql<{ id: string; email: string }[]>`
      SELECT id, email FROM users WHERE email = ${email}
    `;
    if (!target) throw notFound("User not found");
    const inserted = await sql`
      INSERT INTO workspace_members (workspace_id, user_id, role)
      VALUES (${workspaceId}, ${target.id}, 'member')
      ON CONFLICT (workspace_id, user_id) DO NOTHING
      RETURNING user_id
    `;
    if (inserted.length === 0) throw conflict("User is already a member");
    return c.json(
      {
        member: {
          userId: target.id,
          email: target.email,
          role: "member" as const,
        },
      },
      201,
    );
  });

  r.get("/workspaces/:workspaceId/projects", auth, async (c) => {
    const user = c.get("user");
    const workspaceId = c.req.param("workspaceId");
    await requireMembership(sql, workspaceId, user.id);
    const projects = await sql<ProjectRow[]>`
      SELECT id, workspace_id AS "workspaceId", name,
             archived_at AS "archivedAt", created_at AS "createdAt",
             updated_at AS "updatedAt"
      FROM projects
      WHERE workspace_id = ${workspaceId}
      ORDER BY created_at ASC, id ASC
    `;
    return c.json({ projects });
  });

  r.post("/workspaces/:workspaceId/projects", auth, async (c) => {
    const user = c.get("user");
    const workspaceId = c.req.param("workspaceId");
    await requireMembership(sql, workspaceId, user.id);
    const body = await readJsonObject(c);
    assertOnlyKeys(body, ["name"]);
    const name = parseName(body.name);
    const [project] = await sql<ProjectRow[]>`
      INSERT INTO projects (workspace_id, name)
      VALUES (${workspaceId}, ${name})
      RETURNING id, workspace_id AS "workspaceId", name,
                archived_at AS "archivedAt", created_at AS "createdAt",
                updated_at AS "updatedAt"
    `;
    return c.json({ project }, 201);
  });

  return r;
}
