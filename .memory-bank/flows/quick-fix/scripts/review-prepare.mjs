import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const input = JSON.parse(fs.readFileSync(0, "utf8"));
const baseFromState = typeof input.state?.runBaseCommit === "string" ? input.state.runBaseCommit : null;
const range = baseFromState ? `${baseFromState}..${input.baseCommit}` : `${input.baseCommit}~1..${input.baseCommit}`;

let diffStat = "";
let patchText = "";
try {
  diffStat = execFileSync("git", ["diff", "--stat", range], {
    cwd: input.workspace,
    encoding: "utf8",
  }).trim();
  patchText = execFileSync("git", ["diff", range], {
    cwd: input.workspace,
    encoding: "utf8",
  }).slice(0, 50_000);
} catch {
  diffStat = "Unable to compute git diff";
}

const diffPath = path.join(input.workDir, "diff.patch");
fs.writeFileSync(diffPath, patchText, "utf8");

console.log(
  JSON.stringify({
    status: "ok",
    report: diffStat || "No code diff",
    promptAppendix: [
      "## Diff Context",
      `- Reviewed commit: \`${input.baseCommit}\``,
      `- Patch file: \`${diffPath}\``,
      patchText ? `\n\`\`\`diff\n${patchText.slice(0, 12_000)}\n\`\`\`` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  }),
);
