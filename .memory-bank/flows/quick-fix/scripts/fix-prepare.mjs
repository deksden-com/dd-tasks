import fs from "node:fs";

const input = JSON.parse(fs.readFileSync(0, "utf8"));
const statePatch = typeof input.state?.runBaseCommit === "string" ? {} : { runBaseCommit: input.baseCommit };
console.log(JSON.stringify({ status: "ok", outcome: "pass", statePatch }));
