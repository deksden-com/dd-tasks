import fs from "node:fs";
import { ensureWorktreeDependencies } from "./worktree-deps.mjs";

const input = JSON.parse(fs.readFileSync(0, "utf8"));
const deps = ensureWorktreeDependencies(input.workspace);
if (!deps.ok) {
  console.log(JSON.stringify({ status: "fail", report: deps.report }));
  process.exit(0);
}

const rawFindings = Array.isArray(input.state?.lastReviewFindings) ? input.state.lastReviewFindings : [];
const statePatch = {
  ...(typeof input.state?.runBaseCommit === "string" ? {} : { runBaseCommit: input.baseCommit }),
  ...(rawFindings.length > 0 ? { lastReviewFindings: [] } : {}),
};

const lines = [];
if (rawFindings.length > 0) {
  lines.push("## Review Findings to Address (from previous round)");
  for (const item of rawFindings) {
    if (typeof item === "string") {
      lines.push(`- ${item}`);
    } else if (item && typeof item === "object") {
      const sev = typeof item.severity === "string" ? `[${item.severity}] ` : "";
      const file = typeof item.file === "string" ? `${item.file}: ` : "";
      const msg =
        typeof item.summary === "string"
          ? item.summary
          : typeof item.message === "string"
            ? item.message
            : JSON.stringify(item);
      lines.push(`- ${sev}${file}${msg}`);
    }
  }
}

console.log(
  JSON.stringify({
    status: "ok",
    outcome: "pass",
    report: rawFindings.length > 0 ? `Carry over ${rawFindings.length} review finding(s)` : "Ready for fix",
    ...(lines.length > 0 ? { promptAppendix: lines.join("\n") } : {}),
    statePatch,
  }),
);
