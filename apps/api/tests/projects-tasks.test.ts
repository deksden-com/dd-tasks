import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createHarness,
  expectError,
  type TestUser,
  uniqueEmail,
} from "./helpers.js";

type Project = {
  id: string;
  workspaceId: string;
  name: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};
type Task = {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
};

describe("SCN-004/SCN-005 projects and tasks", () => {
  const h = createHarness();
  const { req } = h;
  let owner: TestUser;
  let wsId: string;

  beforeAll(async () => {
    owner = await h.register(uniqueEmail("pt-owner"));
    wsId = await h.createWorkspace(owner, "Projects workspace");
  });

  afterAll(async () => {
    await h.close();
  });

  async function projectCall(path: string, body?: unknown): Promise<Project> {
    const res = await req(body === undefined ? "POST" : "PATCH", path, {
      cookie: owner.cookie,
      body,
    });
    const text = await res.text();
    expect(res.status, text).toBe(200);
    return (JSON.parse(text) as { project: Project }).project;
  }

  async function listTasks(projectId: string): Promise<Task[]> {
    const res = await req("GET", `/api/projects/${projectId}/tasks`, {
      cookie: owner.cookie,
    });
    expect(res.status).toBe(200);
    return ((await res.json()) as { tasks: Task[] }).tasks;
  }

  describe("SCN-004 project lifecycle", () => {
    it("create project -> 201 with full shape; listed in workspace", async () => {
      const res = await req("POST", `/api/workspaces/${wsId}/projects`, {
        cookie: owner.cookie,
        body: { name: "  Alpha  " },
      });
      expect(res.status).toBe(201);
      const { project } = (await res.json()) as { project: Project };
      expect(project).toMatchObject({
        workspaceId: wsId,
        name: "Alpha",
        archivedAt: null,
      });
      expect(Object.keys(project).sort()).toEqual([
        "archivedAt",
        "createdAt",
        "id",
        "name",
        "updatedAt",
        "workspaceId",
      ]);

      const list = await req("GET", `/api/workspaces/${wsId}/projects`, {
        cookie: owner.cookie,
      });
      const { projects } = (await list.json()) as { projects: Project[] };
      expect(projects.map((p) => p.id)).toContain(project.id);
    });

    it("create project with empty name / unknown field -> 400", async () => {
      for (const body of [{ name: "" }, { name: "x", unknownField: 1 }, {}]) {
        await expectError(
          await req("POST", `/api/workspaces/${wsId}/projects`, {
            cookie: owner.cookie,
            body,
          }),
          400,
          "VALIDATION_ERROR",
        );
      }
    });

    it("AC17: rename returns the new name", async () => {
      const id = await h.createProject(owner, wsId, "Before");
      const renamed = await projectCall(`/api/projects/${id}`, {
        name: "After",
      });
      expect(renamed).toMatchObject({ id, name: "After" });
      await expectError(
        await req("PATCH", `/api/projects/${id}`, {
          cookie: owner.cookie,
          body: { name: "   " },
        }),
        400,
        "VALIDATION_ERROR",
      );
    });

    it("AC18: archive sets archivedAt, restore clears it; both idempotent", async () => {
      const id = await h.createProject(owner, wsId, "Lifecycle");
      const archived = await projectCall(`/api/projects/${id}/archive`);
      expect(archived.archivedAt).not.toBeNull();
      const again = await projectCall(`/api/projects/${id}/archive`);
      expect(again.archivedAt).toBe(archived.archivedAt);

      // Rename stays allowed while archived.
      const renamed = await projectCall(`/api/projects/${id}`, {
        name: "Lifecycle renamed",
      });
      expect(renamed).toMatchObject({
        name: "Lifecycle renamed",
        archivedAt: archived.archivedAt,
      });

      const list = await req("GET", `/api/workspaces/${wsId}/projects`, {
        cookie: owner.cookie,
      });
      const { projects } = (await list.json()) as { projects: Project[] };
      expect(projects.find((p) => p.id === id)?.archivedAt).toBe(
        archived.archivedAt,
      );

      const restored = await projectCall(`/api/projects/${id}/restore`);
      expect(restored.archivedAt).toBeNull();
      const restoredAgain = await projectCall(`/api/projects/${id}/restore`);
      expect(restoredAgain.archivedAt).toBeNull();
    });

    it("AC19/AC20: archived project -> 409 on task mutations, 200 list; restore re-enables", async () => {
      const id = await h.createProject(owner, wsId, "Read-only");
      const existing = await h.createTask(owner, id, {
        title: "Existing",
        description: "kept",
      });
      await projectCall(`/api/projects/${id}/archive`);

      await expectError(
        await req("POST", `/api/projects/${id}/tasks`, {
          cookie: owner.cookie,
          body: { title: "Blocked" },
        }),
        409,
        "CONFLICT",
      );
      await expectError(
        await req("PATCH", `/api/tasks/${existing.id}`, {
          cookie: owner.cookie,
          body: { title: "Blocked" },
        }),
        409,
        "CONFLICT",
      );
      await expectError(
        await req("DELETE", `/api/tasks/${existing.id}`, {
          cookie: owner.cookie,
        }),
        409,
        "CONFLICT",
      );

      const tasks = await listTasks(id);
      expect(tasks).toHaveLength(1);
      expect(tasks[0]).toMatchObject({
        id: existing.id,
        title: "Existing",
        description: "kept",
      });

      await projectCall(`/api/projects/${id}/restore`);
      const created = await h.createTask(owner, id, { title: "Allowed" });
      const patch = await req("PATCH", `/api/tasks/${existing.id}`, {
        cookie: owner.cookie,
        body: { title: "Existing edited" },
      });
      expect(patch.status).toBe(200);
      const del = await req("DELETE", `/api/tasks/${created.id}`, {
        cookie: owner.cookie,
      });
      expect(del.status).toBe(204);
      expect((await listTasks(id)).map((t) => t.title)).toEqual([
        "Existing edited",
      ]);
    });
  });

  describe("SCN-005 task CRUD", () => {
    let projectId: string;

    beforeAll(async () => {
      projectId = await h.createProject(owner, wsId, "Tasks");
    });

    it("AC21: title only -> description null; with description -> stored", async () => {
      const res = await req("POST", `/api/projects/${projectId}/tasks`, {
        cookie: owner.cookie,
        body: { title: "  Only title  " },
      });
      expect(res.status).toBe(201);
      const { task } = (await res.json()) as { task: Task };
      expect(task).toMatchObject({
        projectId,
        title: "Only title",
        description: null,
      });
      expect(Object.keys(task).sort()).toEqual([
        "createdAt",
        "description",
        "id",
        "projectId",
        "title",
        "updatedAt",
      ]);

      const withDesc = await h.createTask(owner, projectId, {
        title: "With description",
        description: "Some details",
      });
      expect(withDesc.description).toBe("Some details");

      const blank = await h.createTask(owner, projectId, {
        title: "Blank description",
        description: "   ",
      });
      expect(blank.description).toBeNull();

      const tasks = await listTasks(projectId);
      expect(tasks.map((t) => t.title)).toEqual([
        "Only title",
        "With description",
        "Blank description",
      ]);
      expect(tasks[1]?.description).toBe("Some details");
    });

    it("AC22: PATCH updates title and/or description; description null clears it", async () => {
      const task = await h.createTask(owner, projectId, {
        title: "Patch me",
        description: "Original",
      });

      async function patch(body: unknown): Promise<Task> {
        const res = await req("PATCH", `/api/tasks/${task.id}`, {
          cookie: owner.cookie,
          body,
        });
        const text = await res.text();
        expect(res.status, text).toBe(200);
        return (JSON.parse(text) as { task: Task }).task;
      }

      expect(await patch({ title: "Patched" })).toMatchObject({
        title: "Patched",
        description: "Original",
      });
      expect(await patch({ description: "New desc" })).toMatchObject({
        title: "Patched",
        description: "New desc",
      });
      expect(
        await patch({ title: "Both", description: "Both desc" }),
      ).toMatchObject({
        title: "Both",
        description: "Both desc",
      });
      expect(await patch({ description: null })).toMatchObject({
        title: "Both",
        description: null,
      });
      await patch({ description: "again" });
      expect(await patch({ description: "" })).toMatchObject({
        description: null,
      });

      const listed = (await listTasks(projectId)).find((t) => t.id === task.id);
      expect(listed).toMatchObject({ title: "Both", description: null });
    });

    it("AC23: DELETE -> 204 and the task is no longer listed", async () => {
      const task = await h.createTask(owner, projectId, { title: "Delete me" });
      const res = await req("DELETE", `/api/tasks/${task.id}`, {
        cookie: owner.cookie,
      });
      expect(res.status).toBe(204);
      expect((await listTasks(projectId)).map((t) => t.id)).not.toContain(
        task.id,
      );
      await expectError(
        await req("DELETE", `/api/tasks/${task.id}`, { cookie: owner.cookie }),
        404,
        "NOT_FOUND",
      );
    });

    it("AC24: invalid create bodies -> 400 VALIDATION_ERROR", async () => {
      const bodies: unknown[] = [
        { title: "" },
        { title: "   " },
        { title: "x".repeat(201) },
        { title: "ok", unknownField: true },
        { description: "no title" },
        { title: "ok", description: 42 },
        { title: "ok", description: "d".repeat(5001) },
        [],
      ];
      for (const body of bodies) {
        await expectError(
          await req("POST", `/api/projects/${projectId}/tasks`, {
            cookie: owner.cookie,
            body,
          }),
          400,
          "VALIDATION_ERROR",
        );
      }
      // Boundary: exactly 200 characters is accepted.
      const max = await h.createTask(owner, projectId, {
        title: "y".repeat(200),
      });
      expect(max.title).toHaveLength(200);
    });

    it("AC24: invalid PATCH bodies (incl. empty body) -> 400", async () => {
      const task = await h.createTask(owner, projectId, { title: "Validate" });
      const bodies: unknown[] = [
        {},
        { title: "" },
        { title: "   " },
        { title: "x".repeat(201) },
        { unknownField: "x" },
        { title: "ok", unknownField: "x" },
      ];
      for (const body of bodies) {
        await expectError(
          await req("PATCH", `/api/tasks/${task.id}`, {
            cookie: owner.cookie,
            body,
          }),
          400,
          "VALIDATION_ERROR",
        );
      }
      const listed = (await listTasks(projectId)).find((t) => t.id === task.id);
      expect(listed?.title).toBe("Validate");
    });

    it("AC24: non-JSON Content-Type, missing Content-Type and malformed JSON -> 400", async () => {
      const task = await h.createTask(owner, projectId, { title: "CT" });
      const targets: [string, string][] = [
        ["POST", `/api/projects/${projectId}/tasks`],
        ["PATCH", `/api/tasks/${task.id}`],
      ];
      for (const [method, path] of targets) {
        await expectError(
          await req(method, path, {
            cookie: owner.cookie,
            body: JSON.stringify({ title: "x" }),
            contentType: "text/plain",
          }),
          400,
          "VALIDATION_ERROR",
        );
        await expectError(
          await req(method, path, {
            cookie: owner.cookie,
            body: JSON.stringify({ title: "x" }),
            contentType: null,
          }),
          400,
          "VALIDATION_ERROR",
        );
        await expectError(
          await req(method, path, {
            cookie: owner.cookie,
            body: "{not json",
          }),
          400,
          "VALIDATION_ERROR",
        );
      }
    });
  });
});
