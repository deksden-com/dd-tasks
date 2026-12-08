import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDb, runMigrations } from "./index.js";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(currentDir, "../../drizzle");

const ctx = createDb();
try {
  const applied = await runMigrations(ctx.sql, migrationsDir);
  console.log(JSON.stringify({ ok: true, applied }));
} finally {
  await ctx.close();
}
