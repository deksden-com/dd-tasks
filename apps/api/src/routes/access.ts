import type { Sql } from "postgres";
import { notFound } from "../errors.js";
import { isUuid, type TaskPriority } from "../validation.js";

export type Role = "owner" | "member";

export type ProjectRow = {
  id: string;
  workspaceId: string;
  name: string;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type TaskRow = {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * Resolves the caller's role in a workspace. Missing workspace, non-member
 * and malformed UUID are indistinguishable: all throw 404.
 */
export async function requireMembership(
  sql: Sql,
  workspaceId: string,
  userId: string,
): Promise<{ role: Role }> {
  if (!isUuid(workspaceId)) throw notFound();
  const rows = await sql<{ role: Role }[]>`
    SELECT role FROM workspace_members
    WHERE workspace_id = ${workspaceId} AND user_id = ${userId}
  `;
  const row = rows[0];
  if (!row) throw notFound();
  return { role: row.role };
}

export async function loadProjectForUser(
  sql: Sql,
  projectId: string,
  userId: string,
): Promise<{ project: ProjectRow; role: Role }> {
  if (!isUuid(projectId)) throw notFound();
  const rows = await sql<(ProjectRow & { role: Role })[]>`
    SELECT p.id, p.workspace_id AS "workspaceId", p.name,
           p.archived_at AS "archivedAt", p.created_at AS "createdAt",
           p.updated_at AS "updatedAt", m.role
    FROM projects p
    JOIN workspace_members m
      ON m.workspace_id = p.workspace_id AND m.user_id = ${userId}
    WHERE p.id = ${projectId}
  `;
  const row = rows[0];
  if (!row) throw notFound();
  const { role, ...project } = row;
  return { project, role };
}

export async function loadTaskForUser(
  sql: Sql,
  taskId: string,
  userId: string,
): Promise<{ task: TaskRow; project: ProjectRow; role: Role }> {
  if (!isUuid(taskId)) throw notFound();
  const rows = await sql<
    {
      id: string;
      projectId: string;
      title: string;
      description: string | null;
      priority: TaskPriority;
      createdAt: Date;
      updatedAt: Date;
      pWorkspaceId: string;
      pName: string;
      pArchivedAt: Date | null;
      pCreatedAt: Date;
      pUpdatedAt: Date;
      role: Role;
    }[]
  >`
    SELECT t.id, t.project_id AS "projectId", t.title, t.description,
           t.priority, t.created_at AS "createdAt", t.updated_at AS "updatedAt",
           p.workspace_id AS "pWorkspaceId", p.name AS "pName",
           p.archived_at AS "pArchivedAt", p.created_at AS "pCreatedAt",
           p.updated_at AS "pUpdatedAt", m.role
    FROM tasks t
    JOIN projects p ON p.id = t.project_id
    JOIN workspace_members m
      ON m.workspace_id = p.workspace_id AND m.user_id = ${userId}
    WHERE t.id = ${taskId}
  `;
  const r = rows[0];
  if (!r) throw notFound();
  return {
    task: {
      id: r.id,
      projectId: r.projectId,
      title: r.title,
      description: r.description,
      priority: r.priority,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    },
    project: {
      id: r.projectId,
      workspaceId: r.pWorkspaceId,
      name: r.pName,
      archivedAt: r.pArchivedAt,
      createdAt: r.pCreatedAt,
      updatedAt: r.pUpdatedAt,
    },
    role: r.role,
  };
}
