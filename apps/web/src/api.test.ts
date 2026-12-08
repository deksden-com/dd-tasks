import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  archiveProject,
  createTask,
  deleteTask,
  getMe,
  listWorkspaces,
  login,
  logout,
  updateTask,
} from "./api";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function mockFetch(response: Response) {
  const fn = vi.fn(async () => response);
  vi.stubGlobal("fetch", fn);
  return fn;
}

function lastCall(fn: ReturnType<typeof mockFetch>) {
  const call = fn.mock.calls.at(-1) as unknown as [string, RequestInit];
  return { url: call[0], init: call[1] };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("api client", () => {
  it("parses the error envelope into ApiError", async () => {
    mockFetch(
      jsonResponse(401, {
        error: { code: "UNAUTHORIZED", message: "Invalid email or password" },
      }),
    );
    const err = await login({ email: "a@b.c", password: "x" }).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
      message: "Invalid email or password",
    });
  });

  it("falls back to a generic ApiError for non-JSON errors", async () => {
    mockFetch(new Response("boom", { status: 502 }));
    const err = await getMe().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 502, code: "HTTP_ERROR" });
  });

  it("sends JSON body, Content-Type and same-origin credentials", async () => {
    const fn = mockFetch(
      jsonResponse(200, { user: { id: "u1", email: "a@b.c" } }),
    );
    const user = await login({ email: "a@b.c", password: "secret123" });
    expect(user).toEqual({ id: "u1", email: "a@b.c" });
    const { url, init } = lastCall(fn);
    expect(url).toBe("/api/auth/login");
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("same-origin");
    expect(new Headers(init.headers).get("Content-Type")).toBe(
      "application/json",
    );
    expect(JSON.parse(init.body as string)).toEqual({
      email: "a@b.c",
      password: "secret123",
    });
  });

  it("unwraps list responses with GET and same-origin credentials", async () => {
    const ws = {
      id: "w1",
      name: "Acme",
      role: "owner",
      createdAt: "2026-01-01T00:00:00.000Z",
    };
    const fn = mockFetch(jsonResponse(200, { workspaces: [ws] }));
    await expect(listWorkspaces()).resolves.toEqual([ws]);
    const { url, init } = lastCall(fn);
    expect(url).toBe("/api/workspaces");
    expect(init.method).toBe("GET");
    expect(init.credentials).toBe("same-origin");
    expect(init.body).toBeUndefined();
  });

  it("handles 204 No Content for logout and deleteTask", async () => {
    let fn = mockFetch(new Response(null, { status: 204 }));
    await expect(logout()).resolves.toBeUndefined();
    expect(lastCall(fn)).toMatchObject({
      url: "/api/auth/logout",
      init: { method: "POST", credentials: "same-origin" },
    });

    fn = mockFetch(new Response(null, { status: 204 }));
    await expect(deleteTask("t1")).resolves.toBeUndefined();
    expect(lastCall(fn)).toMatchObject({
      url: "/api/tasks/t1",
      init: { method: "DELETE" },
    });
  });

  it("hits spec paths for project and task mutations", async () => {
    const task = {
      id: "t1",
      projectId: "p1",
      title: "Write docs",
      description: null,
      priority: "medium" as const,
      createdAt: "x",
      updatedAt: "x",
    };
    let fn = mockFetch(jsonResponse(201, { task }));
    await expect(createTask("p1", { title: "Write docs" })).resolves.toEqual(
      task,
    );
    expect(lastCall(fn).url).toBe("/api/projects/p1/tasks");

    fn = mockFetch(jsonResponse(201, { task: { ...task, priority: "high" } }));
    await createTask("p1", { title: "Write docs", priority: "high" });
    expect(JSON.parse(String(lastCall(fn).init.body))).toEqual({
      title: "Write docs",
      priority: "high",
    });

    fn = mockFetch(jsonResponse(200, { task }));
    await updateTask("t1", { title: "New" });
    expect(lastCall(fn)).toMatchObject({
      url: "/api/tasks/t1",
      init: { method: "PATCH" },
    });

    fn = mockFetch(
      jsonResponse(200, {
        project: { id: "p1", archivedAt: "2026-01-01T00:00:00.000Z" },
      }),
    );
    await archiveProject("p1");
    expect(lastCall(fn)).toMatchObject({
      url: "/api/projects/p1/archive",
      init: { method: "POST" },
    });
  });

  it("surfaces 409 CONFLICT for archived project task mutations", async () => {
    mockFetch(
      jsonResponse(409, {
        error: { code: "CONFLICT", message: "Project is archived" },
      }),
    );
    await expect(createTask("p1", { title: "x" })).rejects.toMatchObject({
      status: 409,
      code: "CONFLICT",
    });
  });
});
