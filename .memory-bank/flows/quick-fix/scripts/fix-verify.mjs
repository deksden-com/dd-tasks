import fs from "node:fs";
import { ensureWorktreeDependencies, runCmd } from "./worktree-deps.mjs";

const input = JSON.parse(fs.readFileSync(0, "utf8"));
const workspace = input.workspace;

const deps = ensureWorktreeDependencies(workspace);
if (!deps.ok) {
  console.log(JSON.stringify({ status: "fail", report: deps.report }));
  process.exit(0);
}

const checks = [
  ["pnpm", ["run", "format:check"]],
  ["pnpm", ["run", "lint"]],
  ["pnpm", ["run", "typecheck"]],
  ["pnpm", ["run", "test:web"]],
  ["pnpm", ["run", "build"]],
  ["pnpm", ["run", "docs:check"]],
];

for (const [cmd, args] of checks) {
  const res = runCmd(workspace, cmd, args);
  if (res.status !== 0 || res.error) {
    const errText = res.error ? `${res.error.message}\n` : "";
    const out = `${errText}${res.stdout ?? ""}\n${res.stderr ?? ""}`.trim().slice(-4000);
    const codeLabel = res.status !== null ? `exit ${res.status}` : `signal ${res.signal ?? "error"}`;
    console.log(
      JSON.stringify({
        status: "fix",
        report: `Command \`${cmd} ${args.join(" ")}\` failed (${codeLabel}):\n${out}`,
      }),
    );
    process.exit(0);
  }
}

console.log(
  JSON.stringify({
    status: "ok",
    outcome: "pass",
    report: "Verified format:check, lint, typecheck, test:web, build, and docs:check",
  }),
);
