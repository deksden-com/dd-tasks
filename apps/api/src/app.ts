import { Hono } from "hono";
import type { DbContext } from "./db/index.js";
import { HttpError } from "./errors.js";
import { authRoutes } from "./routes/auth.js";
import { projectRoutes } from "./routes/projects.js";
import { taskRoutes } from "./routes/tasks.js";
import { workspaceRoutes } from "./routes/workspaces.js";

export { HttpError };

export function createApp(ctx: Pick<DbContext, "sql" | "db">): Hono {
  const app = new Hono();

  app.get("/api/health", async (c) => {
    await ctx.sql`SELECT 1`;
    return c.json({ ok: true, db: "connected" });
  });

  // Route factories attach requireUser per route (never via use()), so
  // unknown paths fall through to notFound and public routes stay public.
  app.route("/api", authRoutes(ctx));
  app.route("/api", workspaceRoutes(ctx));
  app.route("/api", projectRoutes(ctx));
  app.route("/api", taskRoutes(ctx));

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
