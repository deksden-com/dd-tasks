import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const input = JSON.parse(fs.readFileSync(0, "utf8"));
const baseFromState = typeof input.state?.runBaseCommit === "string" ? input.state.runBaseCommit : null;
const range = baseFromState ? `${baseFromState}..${input.baseCommit}` : `${input.baseCommit}~1..${input.baseCommit}`;

const PATCH_CAP = 50_000;
const INLINE_CAP = 12_000;

let diffStat = "";
let fullPatch = "";
try {
  diffStat = execFileSync("git", ["-c", "core.quotePath=false", "diff", "--stat", range, "--"], {
    cwd: input.workspace,
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  }).trim();
  fullPatch = execFileSync("git", ["-c", "core.quotePath=false", "diff", range, "--"], {
    cwd: input.workspace,
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  });
} catch (err) {
  console.log(
    JSON.stringify({
      status: "fail",
      report: `Unable to compute git diff for ${range}: ${err instanceof Error ? err.message : String(err)}`,
    }),
  );
  process.exit(0);
}

const filesDir = path.join(input.workDir, "files");
fs.mkdirSync(filesDir, { recursive: true });
const diffPath = path.join(filesDir, "diff.patch");
const patchForFile =
  fullPatch.length > PATCH_CAP
    ? `${fullPatch.slice(0, PATCH_CAP)}\n...[truncated ${fullPatch.length - PATCH_CAP} chars; run git diff ${range}]`
    : fullPatch;
fs.writeFileSync(diffPath, patchForFile, "utf8");

const inlinePatch =
  fullPatch.length > INLINE_CAP
    ? `${fullPatch.slice(0, INLINE_CAP)}\n...[truncated ${fullPatch.length - INLINE_CAP} chars; full patch at ${diffPath}]`
    : fullPatch;

console.log(
  JSON.stringify({
    status: "ok",
    report: diffStat || "No code diff",
    promptAppendix: [
      "## Diff Context",
      `- Note: workspace \`cwd\` is still at pre-fix base commit \`${baseFromState ?? "base"}\` because the temporary \`fix\` worktree was cleaned up. Inspect \`${diffPath}\` or use \`git diff ${range}\` / \`git show ${input.baseCommit}:<path>\` instead of reading working-tree files expecting the fix edits.`,
      `- Reviewed commit: \`${input.baseCommit}\` (range \`${range}\`)`,
      `- Patch file: \`${diffPath}\``,
      `- Write your JSON verdict strictly to \`${path.join(input.workDir, "review.json")}\`.`,
      inlinePatch ? `\n\`\`\`diff\n${inlinePatch}\n\`\`\`` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  }),
);
