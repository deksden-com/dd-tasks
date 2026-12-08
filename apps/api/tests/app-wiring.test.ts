import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createDb } from "../src/db/index.js";

// DB-free: none of these paths issue queries (validation / missing cookie
// short-circuit before any SQL), so no running PostgreSQL is required.
describe("API route wiring", () => {
  const dbCtx = createDb();
  const app = createApp(dbCtx);

  afterAll(async () => {
    await dbCtx.close();
  });

  async function errorCode(res: Response): Promise<string> {
    const body = (await res.json()) as { error: { code: string } };
    return body.error.code;
  }

  function postJson(path: string, body: unknown): Promise<Response> {
    return Promise.resolve(
      app.request(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
  }

  it("unknown /api route -> 404 NOT_FOUND", async () => {
    const res = await app.request("/api/x");
    expect(res.status).toBe(404);
    expect(await errorCode(res)).toBe("NOT_FOUND");
  });

  it("POST /api/auth/login with {} -> 400 VALIDATION_ERROR (public route)", async () => {
    const res = await postJson("/api/auth/login", {});
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe("VALIDATION_ERROR");
  });

  it("POST /api/auth/register with {} -> 400 VALIDATION_ERROR (public route)", async () => {
    const res = await postJson("/api/auth/register", {});
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe("VALIDATION_ERROR");
  });

  it("GET /api/workspaces without cookie -> 401 UNAUTHORIZED", async () => {
    const res = await app.request("/api/workspaces");
    expect(res.status).toBe(401);
    expect(await errorCode(res)).toBe("UNAUTHORIZED");
  });

  it("GET /api/workspaces/not-a-uuid without cookie -> 401 UNAUTHORIZED", async () => {
    const res = await app.request("/api/workspaces/not-a-uuid");
    expect(res.status).toBe(401);
    expect(await errorCode(res)).toBe("UNAUTHORIZED");
  });
});
