import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const input = JSON.parse(fs.readFileSync(0, "utf8"));

try {
  const dirtyTracked = execFileSync("git", ["diff", "--name-only"], {
    cwd: input.workspace,
    encoding: "utf8",
  }).trim();
  if (dirtyTracked) {
    console.log(
      JSON.stringify({
        status: "fix",
        report: `review stage is read-only and must not modify tracked files in workspace:\n${dirtyTracked}`,
      }),
    );
    process.exit(0);
  }
} catch {
  // ignore git check errors if workspace is not a git repo
}

let reviewPath = path.join(input.workDir, "files", "review.json");
if (!fs.existsSync(reviewPath)) {
  reviewPath = path.join(input.workDir, "review.json");
}
if (!fs.existsSync(reviewPath) || !fs.statSync(reviewPath).isFile()) {
  console.log(JSON.stringify({ status: "fix", report: "Missing review.json file in workDir or workDir/files" }));
  process.exit(0);
}

let review;
try {
  review = JSON.parse(fs.readFileSync(reviewPath, "utf8"));
} catch {
  console.log(JSON.stringify({ status: "fix", report: "review.json is not valid JSON" }));
  process.exit(0);
}

if (!review || typeof review !== "object" || Array.isArray(review)) {
  console.log(JSON.stringify({ status: "fix", report: "review.json must be a JSON object" }));
  process.exit(0);
}

if (review.verdict !== "approve" && review.verdict !== "request_changes") {
  console.log(JSON.stringify({ status: "fix", report: 'review.json.verdict must be "approve" or "request_changes"' }));
  process.exit(0);
}

if (review.findings !== undefined && !Array.isArray(review.findings)) {
  console.log(JSON.stringify({ status: "fix", report: "review.json.findings must be an array" }));
  process.exit(0);
}

const findings = Array.isArray(review.findings) ? review.findings : [];
const validFinding = (item) => {
  if (typeof item === "string") return item.trim().length > 0;
  if (!item || typeof item !== "object" || Array.isArray(item)) return false;
  const text = item.summary ?? item.message;
  return typeof text === "string" && text.trim().length > 0;
};
if (findings.some((item) => !validFinding(item))) {
  console.log(
    JSON.stringify({
      status: "fix",
      report: 'Each item in review.json.findings[] must be a non-empty string or object with "summary" / "message"',
    }),
  );
  process.exit(0);
}

if (review.verdict === "request_changes" && findings.length === 0) {
  console.log(JSON.stringify({ status: "fix", report: 'review.json verdict="request_changes" must list findings[]' }));
  process.exit(0);
}

const needsRevision = review.verdict === "request_changes";
console.log(
  JSON.stringify({
    status: "ok",
    outcome: needsRevision ? "revise" : "pass",
    report: `Quick review: ${review.verdict} (${findings.length} finding(s))`,
    publishFiles: ["review.json"],
    statePatch: { lastReviewFindings: needsRevision ? findings : [] },
  }),
);
