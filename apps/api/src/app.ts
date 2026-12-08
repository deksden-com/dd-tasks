import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { DbContext } from "./db/index.js";

export class HttpError extends Error {
  constructor(
    public readonly status: ContentfulStatusCode,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function createApp(ctx: Pick<DbContext, "sql" | "db">): Hono {
  const app = new Hono();

  app.get("/api/health", async (c) => {
    await ctx.sql`SELECT 1`;
    return c.json({ ok: true, db: "connected" });
  });

  app.notFound((c) => {
    return c.json(
      { error: { code: "NOT_FOUND", message: "Route not found" } },
      404,
    );
  });

  app.onError((err, c) => {
    if (err instanceof HttpError) {
      return c.json(
        { error: { code: err.code, message: err.message } },
        err.status,
      );
    }
    return c.json(
      { error: { code: "INTERNAL_ERROR", message: "Internal server error" } },
      500,
    );
  });

  return app;
}
