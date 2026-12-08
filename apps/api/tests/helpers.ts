import { randomBytes, randomUUID } from "node:crypto";
import type { Hono } from "hono";
import { expect } from "vitest";
import { createApp } from "../src/app.js";
import { createDb, type DbContext } from "../src/db/index.js";

export const PASSWORD = "correct-horse-battery";

export type TestUser = { id: string; email: string; cookie: string };
export type ErrorBody = { error: { code: string; message: string } };

export function uniqueEmail(prefix = "user"): string {
  return `${prefix}-${Date.now()}-${randomBytes(4).toString("hex")}@example.test`;
}

export function randomUuid(): string {
  return randomUUID();
}

/** Extracts the raw `dd_session` token from a Set-Cookie header. */
export function sessionToken(res: Response): string {
  const header = res.headers.get("set-cookie") ?? "";
  const match = /dd_session=([^;]*)/.exec(header);
  if (!match) throw new Error(`no dd_session in Set-Cookie: ${header}`);
  return match[1] ?? "";
}

export type Harness = {
  ctx: DbContext;
  app: Hono;
  req: (
    method: string,
    path: string,
    opts?: { cookie?: string; body?: unknown; contentType?: string | null },
  ) => Promise<Response>;
  register: (email?: string) => Promise<TestUser>;
  createWorkspace: (u: TestUser, name?: string) => Promise<string>;
  createProject: (
    u: TestUser,
    workspaceId: string,
    name?: string,
  ) => Promise<string>;
  createTask: (
    u: TestUser,
    projectId: string,
    body?: Record<string, unknown>,
  ) => Promise<{ id: string; title: string; description: string | null }>;
  addMember: (
    owner: TestUser,
    workspaceId: string,
    email: string,
  ) => Promise<Response>;
  close: () => Promise<void>;
};

export function createHarness(): Harness {
  const ctx = createDb();
  const app = createApp(ctx);

  const req: Harness["req"] = async (method, path, opts = {}) => {
    const headers: Record<string, string> = {};
    if (opts.cookie) headers.cookie = `dd_session=${opts.cookie}`;
    let body: string | undefined;
    if (opts.body !== undefined) {
      body =
        typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body);
      if (opts.contentType !== null) {
        headers["content-type"] = opts.contentType ?? "application/json";
      }
    }
    return app.request(path, { method, headers, body });
  };

  async function json<T>(res: Response, status: number): Promise<T> {
    const text = await res.text();
    expect(res.status, text).toBe(status);
    return JSON.parse(text) as T;
  }

  const register: Harness["register"] = async (email = uniqueEmail()) => {
    const res = await req("POST", "/api/auth/register", {
      body: { email, password: PASSWORD },
    });
    const cookie = sessionToken(res);
    const data = await json<{ user: { id: string; email: string } }>(res, 201);
    return { id: data.user.id, email: data.user.email, cookie };
  };

  const createWorkspace: Harness["createWorkspace"] = async (u, name) => {
    const res = await req("POST", "/api/workspaces", {
      cookie: u.cookie,
      body: { name: name ?? `ws-${randomBytes(3).toString("hex")}` },
    });
    return (await json<{ workspace: { id: string } }>(res, 201)).workspace.id;
  };

  const createProject: Harness["createProject"] = async (u, wsId, name) => {
    const res = await req("POST", `/api/workspaces/${wsId}/projects`, {
      cookie: u.cookie,
      body: { name: name ?? `proj-${randomBytes(3).toString("hex")}` },
    });
    return (await json<{ project: { id: string } }>(res, 201)).project.id;
  };

  const createTask: Harness["createTask"] = async (u, projectId, body) => {
    const res = await req("POST", `/api/projects/${projectId}/tasks`, {
      cookie: u.cookie,
      body: body ?? { title: `task-${randomBytes(3).toString("hex")}` },
    });
    return (
      await json<{
        task: { id: string; title: string; description: string | null };
      }>(res, 201)
    ).task;
  };

  const addMember: Harness["addMember"] = (owner, wsId, email) =>
    req("POST", `/api/workspaces/${wsId}/members`, {
      cookie: owner.cookie,
      body: { email },
    });

  return {
    ctx,
    app,
    req,
    register,
    createWorkspace,
    createProject,
    createTask,
    addMember,
    close: () => ctx.close(),
  };
}

export async function expectError(
  res: Response,
  status: number,
  code: string,
): Promise<ErrorBody> {
  const text = await res.text();
  expect(res.status, text).toBe(status);
  const body = JSON.parse(text) as ErrorBody;
  expect(body.error.code).toBe(code);
  expect(typeof body.error.message).toBe("string");
  return body;
}
