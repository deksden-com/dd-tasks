import fs from "node:fs";
import path from "node:path";

const input = JSON.parse(fs.readFileSync(0, "utf8"));
let reviewPath = path.join(input.workDir, "files", "review.json");
if (!fs.existsSync(reviewPath)) {
  reviewPath = path.join(input.workDir, "review.json");
}
if (!fs.existsSync(reviewPath)) {
  console.log(JSON.stringify({ status: "fix", report: "Missing review.json in workDir or workDir/files" }));
  process.exit(0);
}

let review;
try {
  review = JSON.parse(fs.readFileSync(reviewPath, "utf8"));
} catch {
  console.log(JSON.stringify({ status: "fix", report: "review.json is not valid JSON" }));
  process.exit(0);
}

if (review.verdict !== "approve" && review.verdict !== "request_changes") {
  console.log(JSON.stringify({ status: "fix", report: 'review.json.verdict must be "approve" or "request_changes"' }));
  process.exit(0);
}

const findings = Array.isArray(review.findings) ? review.findings : [];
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
