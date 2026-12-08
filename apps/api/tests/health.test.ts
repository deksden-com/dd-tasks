import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createDb } from "../src/db/index.js";

describe("SCN-001 foundation health API", () => {
  const dbCtx = createDb();
  const app = createApp(dbCtx);

  afterAll(async () => {
    await dbCtx.close();
  });

  it("GET /api/health confirms PostgreSQL connectivity", async () => {
    const res = await app.request("/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, db: "connected" });
  });

  it("returns structured 404 JSON on unknown routes", async () => {
    const res = await app.request("/api/does-not-exist");
    expect(res.status).toBe(404);
    const body = (await res.json()) as {
      error: { code: string; message: string };
    };
    expect(body.error.code).toBe("NOT_FOUND");
  });
});
