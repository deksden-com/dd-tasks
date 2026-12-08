import { Hono } from "hono";
import type { AppEnv } from "../auth/session.js";
import { requireUser } from "../auth/session.js";
import type { DbContext } from "../db/index.js";
import { conflict, validation } from "../errors.js";
import {
  assertOnlyKeys,
  parseDescription,
  parsePriority,
  parseTitle,
  readJsonObject,
} from "../validation.js";
import { loadProjectForUser, loadTaskForUser, type TaskRow } from "./access.js";

const ARCHIVED = "Project is archived; tasks are read-only";

export function taskRoutes(ctx: Pick<DbContext, "sql" | "db">) {
  const { sql } = ctx;
  const r = new Hono<AppEnv>();
  const auth = requireUser(sql);

  // Listing is allowed for archived projects.
  r.get("/projects/:projectId/tasks", auth, async (c) => {
    const user = c.get("user");
    const { project } = await loadProjectForUser(
      sql,
      c.req.param("projectId"),
      user.id,
    );
    const tasks = await sql<TaskRow[]>`
      SELECT id, project_id AS "projectId", title, description, priority,
             created_at AS "createdAt", updated_at AS "updatedAt"
      FROM tasks
      WHERE project_id = ${project.id}
      ORDER BY created_at ASC, id ASC
    `;
    return c.json({ tasks });
  });

  r.post("/projects/:projectId/tasks", auth, async (c) => {
    const user = c.get("user");
    const { project } = await loadProjectForUser(
      sql,
      c.req.param("projectId"),
      user.id,
    );
    const body = await readJsonObject(c);
    assertOnlyKeys(body, ["title", "description", "priority"]);
    const title = parseTitle(body.title);
    const description = parseDescription(body.description) ?? null;
    const priority =
      "priority" in body ? parsePriority(body.priority) : "medium";
    if (project.archivedAt) throw conflict(ARCHIVED);
    // The archived guard is repeated in SQL to close the check/insert race.
    const [task] = await sql<TaskRow[]>`
      INSERT INTO tasks (project_id, title, description, priority)
      SELECT p.id, ${title}, ${description}, ${priority}
      FROM projects p
      WHERE p.id = ${project.id} AND p.archived_at IS NULL
      RETURNING id, project_id AS "projectId", title, description, priority,
                created_at AS "createdAt", updated_at AS "updatedAt"
    `;
    if (!task) throw conflict(ARCHIVED);
    return c.json({ task }, 201);
  });

  r.patch("/tasks/:taskId", auth, async (c) => {
    const user = c.get("user");
    const { task, project } = await loadTaskForUser(
      sql,
      c.req.param("taskId"),
      user.id,
    );
    const body = await readJsonObject(c);
    assertOnlyKeys(body, ["title", "description", "priority"]);
    const hasTitle = "title" in body;
    const hasDescription = "description" in body;
    const hasPriority = "priority" in body;
    if (!hasTitle && !hasDescription && !hasPriority) {
      throw validation(
        "At least one of title, description, priority is required",
      );
    }
    const title = hasTitle ? parseTitle(body.title) : undefined;
    // null / empty / whitespace-only clears the description.
    const description = hasDescription
      ? (parseDescription(body.description) ?? null)
      : undefined;
    const priority = hasPriority ? parsePriority(body.priority) : undefined;
    if (project.archivedAt) throw conflict(ARCHIVED);
    // Unchanged columns keep their current value; no undefined parameters.
    const titleSql = title === undefined ? sql`t.title` : sql`${title}`;
    const descriptionSql =
      description === undefined ? sql`t.description` : sql`${description}`;
    const prioritySql =
      priority === undefined ? sql`t.priority` : sql`${priority}`;
    const [updated] = await sql<TaskRow[]>`
      UPDATE tasks t
      SET title = ${titleSql}, description = ${descriptionSql},
          priority = ${prioritySql}, updated_at = now()
      FROM projects p
      WHERE t.id = ${task.id} AND p.id = t.project_id
        AND p.archived_at IS NULL
      RETURNING t.id, t.project_id AS "projectId", t.title, t.description,
                t.priority, t.created_at AS "createdAt", t.updated_at AS "updatedAt"
    `;
    if (!updated) throw conflict(ARCHIVED);
    return c.json({ task: updated });
  });

  r.delete("/tasks/:taskId", auth, async (c) => {
    const user = c.get("user");
    const { task, project } = await loadTaskForUser(
      sql,
      c.req.param("taskId"),
      user.id,
    );
    if (project.archivedAt) throw conflict(ARCHIVED);
    const deleted = await sql`
      DELETE FROM tasks t
      USING projects p
      WHERE t.id = ${task.id} AND p.id = t.project_id
        AND p.archived_at IS NULL
      RETURNING t.id
    `;
    if (deleted.length === 0) throw conflict(ARCHIVED);
    return c.body(null, 204);
  });

  return r;
}
