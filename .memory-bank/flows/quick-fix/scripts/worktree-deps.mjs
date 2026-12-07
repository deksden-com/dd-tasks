import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export function runCmd(cwd, cmd, args) {
  return spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, CI: "true" },
    maxBuffer: 4 * 1024 * 1024,
  });
}

function formatSpawnFailure(res) {
  const errMsg = res.error ? `${res.error.message}\n` : "";
  const body = `${res.stdout ?? ""}\n${res.stderr ?? ""}`.trim();
  return `${errMsg}${body}`.trim().slice(-4000);
}

function verifyToolsRunnable(cwd) {
  const checks = [
    runCmd(cwd, "pnpm", ["exec", "biome", "--version"]),
    runCmd(cwd, "pnpm", ["exec", "vitest", "--version"]),
    runCmd(cwd, "pnpm", ["exec", "esbuild", "--version"]),
  ];
  return checks.every((r) => r.status === 0 && !r.error);
}

export function ensureWorktreeDependencies(cwd) {
  const nodeModules = path.join(cwd, "node_modules");
  if (!fs.existsSync(nodeModules) || !verifyToolsRunnable(cwd)) {
    let install = runCmd(cwd, "pnpm", ["install", "--offline", "--frozen-lockfile"]);
    if (install.status !== 0 || install.error) {
      install = runCmd(cwd, "pnpm", ["install", "--frozen-lockfile"]);
    }
    if (install.status !== 0 || install.error) {
      return {
        ok: false,
        report: `Failed to install dependencies in worktree:\n${formatSpawnFailure(install)}`,
      };
    }
  }

  const esbuildCheck = runCmd(cwd, "pnpm", ["exec", "esbuild", "--version"]);
  if (esbuildCheck.status !== 0 || esbuildCheck.error) {
    const rebuild = runCmd(cwd, "pnpm", ["rebuild", "esbuild"]);
    const recheck = runCmd(cwd, "pnpm", ["exec", "esbuild", "--version"]);
    if (rebuild.status !== 0 || rebuild.error || recheck.status !== 0 || recheck.error) {
      return {
        ok: false,
        report: `Failed to rebuild runnable esbuild in worktree:\n${formatSpawnFailure(rebuild)}`,
      };
    }
  }

  return { ok: true };
}
