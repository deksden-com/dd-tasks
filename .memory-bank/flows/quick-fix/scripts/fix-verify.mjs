import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const input = JSON.parse(fs.readFileSync(0, "utf8"));
const workspace = input.workspace;

function run(cmd, args) {
  return spawnSync(cmd, args, {
    cwd: workspace,
    encoding: "utf8",
    env: { ...process.env, CI: "true" },
    maxBuffer: 4 * 1024 * 1024,
  });
}

function hasEsbuildBinary() {
  const pnpmDir = path.join(workspace, "node_modules", ".pnpm");
  if (!fs.existsSync(pnpmDir)) return false;
  return fs.readdirSync(pnpmDir).some((entry) => {
    const binPath = path.join(pnpmDir, entry, "node_modules", "esbuild", "bin", "esbuild");
    return fs.existsSync(binPath);
  });
}

// Ensure isolated git worktree has workspace dependencies linked from local pnpm store before verification
if (!fs.existsSync(path.join(workspace, "node_modules"))) {
  const install = run("pnpm", ["install", "--offline", "--frozen-lockfile"]);
  if (install.status !== 0) {
    console.log(
      JSON.stringify({
        status: "fail",
        report: `Failed to install dependencies in worktree:\n${install.stdout}\n${install.stderr}`,
      }),
    );
    process.exit(0);
  }
}

if (!hasEsbuildBinary()) {
  const rebuild = run("pnpm", ["rebuild", "esbuild"]);
  if (rebuild.status !== 0) {
    console.log(
      JSON.stringify({
        status: "fail",
        report: `Failed to rebuild esbuild in worktree:\n${rebuild.stdout}\n${rebuild.stderr}`,
      }),
    );
    process.exit(0);
  }
}

const checks = [
  ["pnpm", ["run", "typecheck"]],
  ["pnpm", ["run", "lint"]],
  ["pnpm", ["run", "test:web"]],
  ["pnpm", ["run", "docs:check"]],
];

for (const [cmd, args] of checks) {
  const res = run(cmd, args);
  if (res.status !== 0) {
    const out = `${res.stdout ?? ""}\n${res.stderr ?? ""}`.trim().slice(-4000);
    console.log(
      JSON.stringify({
        status: "fix",
        report: `Command \`${cmd} ${args.join(" ")}\` failed (exit ${res.status}):\n${out}`,
      }),
    );
    process.exit(0);
  }
}

console.log(
  JSON.stringify({
    status: "ok",
    outcome: "pass",
    report: "Verified typecheck, lint, test:web, and docs:check",
  }),
);
