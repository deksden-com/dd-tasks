import path from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { createDb, runMigrations } from "./db/index.js";

const port = Number(process.env.PORT ?? "3001");
const hostname = process.env.HOST ?? "127.0.0.1";
const dbCtx = createDb();

if (process.env.AUTO_MIGRATE === "1") {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  await runMigrations(dbCtx.sql, path.resolve(currentDir, "../drizzle"));
}

const app = createApp(dbCtx);
const server = serve(
  {
    fetch: app.fetch,
    port,
    hostname,
  },
  (info) => {
    console.log(
      `dd-tasks API listening on http://${info.address}:${info.port}`,
    );
  },
);

async function shutdown(signal: string): Promise<void> {
  console.log(`Received ${signal}, shutting down dd-tasks API`);
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
  await dbCtx.close();
  process.exit(0);
}

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
