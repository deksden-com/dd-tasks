import { Hono } from "hono";
import type { AppEnv } from "../auth/session.js";
import { requireUser } from "../auth/session.js";
import type { DbContext } from "../db/index.js";
import { forbidden, notFound } from "../errors.js";
import { assertOnlyKeys, parseName, readJsonObject } from "../validation.js";
import { loadProjectForUser, type ProjectRow } from "./access.js";

const OWNER_ONLY = "Only owners can manage projects";

export function projectRoutes(ctx: Pick<DbContext, "sql" | "db">) {
  const { sql } = ctx;
  const r = new Hono<AppEnv>();
  const auth = requireUser(sql);

  // Rename is allowed while archived.
  r.patch("/projects/:projectId", auth, async (c) => {
    const user = c.get("user");
    const { project, role } = await loadProjectForUser(
      sql,
      c.req.param("projectId"),
      user.id,
    );
    if (role !== "owner") throw forbidden(OWNER_ONLY);
    const body = await readJsonObject(c);
    assertOnlyKeys(body, ["name"]);
    const name = parseName(body.name);
    const [updated] = await sql<ProjectRow[]>`
      UPDATE projects SET name = ${name}, updated_at = now()
      WHERE id = ${project.id}
      RETURNING id, workspace_id AS "workspaceId", name,
                archived_at AS "archivedAt", created_at AS "createdAt",
                updated_at AS "updatedAt"
    `;
    if (!updated) throw notFound();
    return c.json({ project: updated });
  });

  // Idempotent: archiving an archived project keeps the original archivedAt.
  r.post("/projects/:projectId/archive", auth, async (c) => {
    const user = c.get("user");
    const { project, role } = await loadProjectForUser(
      sql,
      c.req.param("projectId"),
      user.id,
    );
    if (role !== "owner") throw forbidden(OWNER_ONLY);
    const [updated] = await sql<ProjectRow[]>`
      UPDATE projects
      SET archived_at = COALESCE(archived_at, now()),
          updated_at = CASE WHEN archived_at IS NULL THEN now()
                            ELSE updated_at END
      WHERE id = ${project.id}
      RETURNING id, workspace_id AS "workspaceId", name,
                archived_at AS "archivedAt", created_at AS "createdAt",
                updated_at AS "updatedAt"
    `;
    if (!updated) throw notFound();
    return c.json({ project: updated });
  });

  r.post("/projects/:projectId/restore", auth, async (c) => {
    const user = c.get("user");
    const { project, role } = await loadProjectForUser(
      sql,
      c.req.param("projectId"),
      user.id,
    );
    if (role !== "owner") throw forbidden(OWNER_ONLY);
    const [updated] = await sql<ProjectRow[]>`
      UPDATE projects
      SET archived_at = NULL,
          updated_at = CASE WHEN archived_at IS NOT NULL THEN now()
                            ELSE updated_at END
      WHERE id = ${project.id}
      RETURNING id, workspace_id AS "workspaceId", name,
                archived_at AS "archivedAt", created_at AS "createdAt",
                updated_at AS "updatedAt"
    `;
    if (!updated) throw notFound();
    return c.json({ project: updated });
  });

  return r;
}
