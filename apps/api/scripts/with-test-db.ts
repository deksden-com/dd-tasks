import { type ChildProcess, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { runMigrations } from "../src/db/index.js";

const DEFAULT_ADMIN_URL =
  "postgres://dd_tasks:dd_tasks_local@127.0.0.1:55433/postgres";

function parseArgs(argv: string[]): {
  withServers: boolean;
  command: string[];
  cwd: string;
} {
  let withServers = false;
  let cwd = process.cwd();
  const sepIdx = argv.indexOf("--");
  const flagArgs = sepIdx === -1 ? [] : argv.slice(0, sepIdx);
  const command = sepIdx === -1 ? argv : argv.slice(sepIdx + 1);

  for (let i = 0; i < flagArgs.length; i++) {
    const arg = flagArgs[i];
    if (arg === "--with-servers") {
      withServers = true;
    } else if (arg === "--cwd") {
      const nextArg = flagArgs[i + 1];
      if (nextArg) {
        cwd = path.resolve(nextArg);
        i++;
      }
    }
  }
  if (command.length === 0) {
    throw new Error(
      "Usage: tsx scripts/with-test-db.ts [--with-servers] -- <cmd> [args...]",
    );
  }
  return { withServers, command, cwd };
}

function assertLoopbackAdminUrl(rawUrl: string): URL {
  const url = new URL(rawUrl);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host !== "127.0.0.1" && host !== "localhost" && host !== "::1") {
    throw new Error(
      `Refusing non-loopback admin PostgreSQL host: ${url.hostname}`,
    );
  }
  return url;
}

async function allocatePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        server.close(() => reject(new Error("Failed to allocate port")));
        return;
      }
      const { port } = addr;
      server.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

async function waitForHttp(
  url: string,
  child: ChildProcess,
  label: string,
  timeoutMs = 30_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(
        `${label} exited early (code=${child.exitCode}, signal=${child.signalCode})`,
      );
    }
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // keep polling until deadline
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${label} at ${url}`);
}

async function stopGroup(child: ChildProcess): Promise<void> {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null)
    return;
  const target = process.platform === "win32" ? child.pid : -child.pid;
  try {
    process.kill(target, "SIGTERM");
  } catch {
    return;
  }
  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(t);
      resolve();
    };
    child.once("exit", done);
    const t = setTimeout(() => {
      try {
        process.kill(target, "SIGKILL");
      } catch {
        // ignore
      }
      done();
    }, 1500);
    t.unref?.();
  });
}

async function main(): Promise<number> {
  const { withServers, command, cwd } = parseArgs(process.argv.slice(2));
  const apiDir = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
  );
  const repoRoot = path.resolve(apiDir, "../..");
  const migrationsDir = path.resolve(apiDir, "drizzle");

  const adminUrlRaw = process.env.DD_TASKS_TEST_ADMIN_URL ?? DEFAULT_ADMIN_URL;
  const adminUrl = assertLoopbackAdminUrl(adminUrlRaw);
  const dbName = `dd_tasks_test_${crypto.randomBytes(4).toString("hex")}`;

  const testUrl = new URL(adminUrl.toString());
  testUrl.pathname = `/${dbName}`;
  const testDbUrl = testUrl.toString();

  const adminSql = postgres(adminUrl.toString(), {
    max: 2,
    onnotice: () => {},
  });
  const spawnedChildren: ChildProcess[] = [];
  let tmpDir: string | null = null;
  let mainChild: ChildProcess | null = null;

  const cleanupSignals = async (sig: NodeJS.Signals) => {
    if (mainChild?.pid && mainChild.exitCode === null) {
      await stopGroup(mainChild);
    }
    for (const c of spawnedChildren) {
      await stopGroup(c);
    }
    process.exitCode = sig === "SIGINT" ? 130 : 143;
  };
  const onSigInt = () => {
    void cleanupSignals("SIGINT");
  };
  const onSigTerm = () => {
    void cleanupSignals("SIGTERM");
  };
  process.on("SIGINT", onSigInt);
  process.on("SIGTERM", onSigTerm);

  try {
    await adminSql.unsafe(`CREATE DATABASE "${dbName}"`);
    const migSql = postgres(testDbUrl, { max: 2, onnotice: () => {} });
    try {
      await runMigrations(migSql, migrationsDir);
    } finally {
      await migSql.end({ timeout: 5 });
    }

    const childEnv: NodeJS.ProcessEnv = {
      ...process.env,
      DATABASE_URL: testDbUrl,
    };

    if (withServers) {
      const apiPort = await allocatePort();
      let webPort = await allocatePort();
      while (webPort === apiPort) {
        webPort = await allocatePort();
      }
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dd-tasks-pw-"));
      const pwOut = path.join(tmpDir, "test-results");

      const apiChild = spawn("pnpm", ["--filter", "@dd-tasks/api", "start"], {
        cwd: repoRoot,
        detached: process.platform !== "win32",
        stdio: "ignore",
        env: {
          ...childEnv,
          HOST: "127.0.0.1",
          PORT: String(apiPort),
        },
      });
      spawnedChildren.push(apiChild);
      await waitForHttp(
        `http://127.0.0.1:${apiPort}/api/health`,
        apiChild,
        "API server",
      );

      const webChild = spawn(
        "pnpm",
        [
          "--filter",
          "@dd-tasks/web",
          "exec",
          "vite",
          "--host",
          "127.0.0.1",
          "--port",
          String(webPort),
          "--strictPort",
        ],
        {
          cwd: repoRoot,
          detached: process.platform !== "win32",
          stdio: "ignore",
          env: {
            ...childEnv,
            API_URL: `http://127.0.0.1:${apiPort}`,
          },
        },
      );
      spawnedChildren.push(webChild);
      await waitForHttp(
        `http://127.0.0.1:${webPort}/`,
        webChild,
        "Web Vite server",
      );

      childEnv.PLAYWRIGHT_BASE_URL = `http://127.0.0.1:${webPort}`;
      childEnv.PLAYWRIGHT_OUTPUT_DIR = pwOut;
    }

    const [cmd, ...cmdArgs] = command;
    if (!cmd) {
      throw new Error("Missing command");
    }
    const exitCode = await new Promise<number>((resolve, reject) => {
      mainChild = spawn(cmd, cmdArgs, {
        cwd,
        env: childEnv,
        detached: process.platform !== "win32",
        stdio: "inherit",
      });
      mainChild.once("error", reject);
      mainChild.once("close", (code, signal) => {
        resolve(code ?? (signal ? 128 : 1));
      });
    });
    return exitCode;
  } finally {
    process.off("SIGINT", onSigInt);
    process.off("SIGTERM", onSigTerm);
    for (const c of spawnedChildren) {
      await stopGroup(c);
    }
    if (tmpDir) {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // best-effort temp cleanup
      }
    }
    try {
      await adminSql.unsafe(
        "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()",
        [dbName],
      );
      await adminSql.unsafe(`DROP DATABASE IF EXISTS "${dbName}"`);
    } finally {
      await adminSql.end({ timeout: 5 });
    }
  }
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
