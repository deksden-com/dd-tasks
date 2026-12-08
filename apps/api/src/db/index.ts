import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import * as schema from "./schema.js";

export const DEFAULT_DATABASE_URL =
  "postgres://dd_tasks:dd_tasks_local@127.0.0.1:55433/dd_tasks_local";

export type AppDb = PostgresJsDatabase<typeof schema>;

export interface DbContext {
  sql: Sql;
  db: AppDb;
  close: () => Promise<void>;
}

export function createDb(
  url = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL,
): DbContext {
  const sql = postgres(url, {
    max: 10,
    onnotice: () => {},
  });
  const db = drizzle(sql, { schema });
  return {
    sql,
    db,
    close: async () => {
      await sql.end({ timeout: 5 });
    },
  };
}

export async function runMigrations(
  sql: Sql,
  migrationsDir: string,
): Promise<string[]> {
  await sql`
    CREATE TABLE IF NOT EXISTS _schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  const entries = (await readdir(migrationsDir))
    .filter((name) => name.endsWith(".sql"))
    .sort((a, b) => a.localeCompare(b));

  const applied: string[] = [];
  for (const filename of entries) {
    const existing = await sql<{ filename: string }[]>`
      SELECT filename FROM _schema_migrations WHERE filename = ${filename}
    `;
    if (existing.length > 0) continue;

    const fullPath = path.join(migrationsDir, filename);
    const body = await readFile(fullPath, "utf8");
    await sql.begin(async (tx) => {
      await tx.unsafe(body);
      await tx.unsafe(
        "INSERT INTO _schema_migrations (filename) VALUES ($1) ON CONFLICT (filename) DO NOTHING",
        [filename],
      );
    });
    applied.push(filename);
  }
  return applied;
}
