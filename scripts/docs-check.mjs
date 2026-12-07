import { readFileSync } from "node:fs";
import { access, readdir, readFile } from "node:fs/promises";
import { dirname, isAbsolute, posix, relative, resolve, sep } from "node:path";
import {
  observeToolErrors,
  sha256,
  toolFailure,
} from "./source-diagnostic.mjs";
import { evidence, progress } from "./test-observation.mjs";

const root = process.cwd();
observeToolErrors({ name: "docs", version: "1" });
const requiredFiles = [
  "README.md",
  ".memory-bank/index.md",
  ".memory-bank/product/overview.md",
  ".memory-bank/system/architecture.md",
  ".memory-bank/engineering/standards.md",
  ".memory-bank/engineering/code-check-profile.json",
  ".memory-bank/operations/runtime-and-checks.md",
  ".memory-bank/scenarios/acceptance.md",
  ".memory-bank/plans/roadmap.md",
  "scripts/bootstrap-workspace.sh",
  "Dockerfile",
  "compose.preview.yml",
  "scripts/preview-build.mjs",
  "scripts/scenario-preview.mjs",
  "scripts/scenario-foundation.mjs",
  "scripts/docs-check.mjs",
];
const errors = [];
const warnings = [];
const checked = [];
const diagnostics = [];
let currentFile = "scripts/docs-check.mjs";
const record = (message, file = currentFile, missing = false) => {
  file = resolve(root, file);
  errors.push(message);
  diagnostics.push({
    message,
    file,
    missing:
      missing || diagnostics.some((item) => item.file === file && item.missing),
  });
};

for (const relativePath of requiredFiles) {
  try {
    await access(resolve(root, relativePath));
    checked.push(relativePath);
    progress(`step_completed:docs:${relativePath}`);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    record(`missing required path: ${relativePath}`, relativePath, true);
  }
}

async function collectMemoryBankMarkdown(dirAbs, relPrefix = ".memory-bank") {
  const results = [];
  let entries = [];
  try {
    entries = await readdir(dirAbs, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return results;
    throw error;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const relPath = posix.join(relPrefix, entry.name);
    if (
      relPath === ".memory-bank/flows" ||
      relPath.startsWith(".memory-bank/flows/")
    )
      continue;
    const full = resolve(dirAbs, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await collectMemoryBankMarkdown(full, relPath)));
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      results.push(relPath);
    }
  }
  return results;
}

const markdownFiles = await collectMemoryBankMarkdown(
  resolve(root, ".memory-bank"),
);
for (const relativePath of markdownFiles) {
  currentFile = relativePath;
  let content = "";
  try {
    content = await readFile(resolve(root, relativePath), "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    continue;
  }
  const frontmatter = parseFrontmatter(content, relativePath);
  if (!frontmatter) {
    record(`missing frontmatter: ${relativePath}`);
    continue;
  }
  for (const key of ["summary", "kind", "status"]) {
    if (!new RegExp(`^${key}:\\s*\\S`, "m").test(frontmatter)) {
      record(`frontmatter ${key} missing: ${relativePath}`);
    }
  }
  for (const target of pathReferences(frontmatter)) {
    await checkReference(target, relativePath, "frontmatter");
  }
  for (const target of markdownLinks(content)) {
    if (isForbiddenEvidenceTarget(target)) {
      record(
        `ignored run directory used as durable evidence link: ${relativePath} -> ${target}`,
      );
      continue;
    }
    await checkReference(target, relativePath, "markdown");
  }
}

const acceptance = await readText(".memory-bank/scenarios/acceptance.md");
const packageJsonRaw = await readText("package.json");
let packageJson = {};
if (!packageJsonRaw.trim()) {
  record("missing package.json", "package.json", true);
} else {
  try {
    packageJson = JSON.parse(packageJsonRaw);
  } catch {
    record("invalid package.json JSON", "package.json");
  }
}
currentFile = "package.json";
if (
  !packageJson.scripts?.["scenario:foundation"] ||
  !packageJson.scripts?.["docs:check"] ||
  !packageJson.scripts?.["preview:build"] ||
  !packageJson.scripts?.["scenario:preview"]
) {
  record(
    "root package scripts must expose foundation/docs and preview build/scenario commands",
  );
}
currentFile = ".memory-bank/scenarios/acceptance.md";
if (
  !acceptance.includes("SCN-001") ||
  !acceptance.includes("SCN-003") ||
  !acceptance.includes("pending_deploy_flow")
) {
  record(
    "acceptance scenarios doc must bind SCN-001, SCN-003, and pending_deploy_flow",
  );
}
if (
  !(
    acceptance.includes("managed localhost") ||
    acceptance.includes("managed-localhost")
  ) ||
  !acceptance.includes("file://") ||
  !/(запрещ|forbidden|prohibit)/i.test(acceptance)
) {
  record(
    "SCN-001 section must document managed localhost browser evidence and file:// prohibition",
  );
}
if (
  !acceptance.includes("phase-06-cleanup") ||
  !acceptance.includes("cleanup failure")
) {
  record(
    "SCN-001 section must document mandatory cleanup and cleanup failure semantics",
  );
}
if (
  !acceptance.includes("preview-checkpoint") ||
  !acceptance.includes("preview-eval-output") ||
  !acceptance.toLowerCase().includes("live-provider") ||
  !acceptance.includes("does_not_prove")
) {
  record(
    "SCN-003 section must document both preview profiles, source/live split and proof limits",
  );
}

console.log(
  JSON.stringify(
    {
      schema_id: "dd-flow/docs-check@1",
      status: errors.length === 0 ? "passed" : "failed",
      checked_files: checked.length,
      checks: {
        required_paths: requiredFiles.length,
        frontmatter_documents: markdownFiles.length,
        durable_link_policy: errors.some((error) =>
          error.includes("ignored run directory"),
        )
          ? "failed"
          : "passed",
        scenario_matrix_binding: errors.every(
          (error) => !error.includes("acceptance scenarios doc must bind"),
        ),
      },
      warnings,
      errors,
    },
    null,
    2,
  ),
);
process.exitCode = errors.length === 0 ? 0 : 1;
const declaration = {
  file: resolve(root, "scripts/docs-check.mjs"),
  sha256: sha256(readFileSync(resolve(root, "scripts/docs-check.mjs"))),
};
const step = JSON.parse(
  process.env.DD_TASKS_CHECK_STEP ??
    JSON.stringify({
      id: "docs",
      ordinal: 0,
      command_sha256: sha256("docs:check"),
    }),
);
evidence(
  { name: "docs", version: "1" },
  { passed: checked.length, failed: diagnostics.length, skipped: 0 },
  diagnostics.map((diagnostic) =>
    toolFailure({
      tool: { name: "docs", version: "1" },
      step,
      diagnostic_code: diagnostic.missing
        ? "required_path_missing"
        : "docs_contract",
      ...diagnostic,
      ...(diagnostic.missing ? { declaration } : {}),
    }),
  ),
);

async function readText(relativePath) {
  try {
    return await readFile(resolve(root, relativePath), "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return "";
  }
}

function parseFrontmatter(content, relativePath) {
  if (!content.startsWith("---\n")) {
    return null;
  }
  const end = content.indexOf("\n---", 4);
  if (end < 0) {
    record(`unterminated frontmatter: ${relativePath}`, relativePath);
    return null;
  }
  return content.slice(4, end);
}

function pathReferences(frontmatter) {
  const mdRefs = [
    ...frontmatter.matchAll(
      /(?:^|[-\s])((?:\.memory-bank|memory-bank|README\.md|scripts|apps)\/[^\s,'"\]]+\.md)/gm,
    ),
  ].map((match) => match[1]);

  const yamlListTargets = [];
  let inList = false;
  for (const line of frontmatter.replace(/\r\n/g, "\n").split("\n")) {
    if (/^(code|skills):\s*$/.test(line.trim())) {
      inList = true;
      continue;
    }
    if (inList) {
      const m = line.match(/^\s*-\s+(.+?)\s*$/);
      if (m) {
        yamlListTargets.push(m[1].replace(/^['"]|['"]$/g, ""));
      } else if (/^\S/.test(line)) {
        inList = false;
      }
    }
  }

  const scopedCodeTargets = yamlListTargets.filter((target) =>
    /^(?:\.memory-bank\/|scripts\/|README\.md$|Dockerfile$|compose\.preview\.yml$|package\.json$)/.test(
      target,
    ),
  );

  return [...new Set([...mdRefs, ...scopedCodeTargets])];
}

function stripMarkdownCode(content) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let inFence = false;
  for (const line of lines) {
    if (/^\s*(`{3,}|~{3,})/.test(line)) {
      inFence = !inFence;
      out.push("");
      continue;
    }
    out.push(inFence ? "" : line.replace(/(`+)(?!`)(?:(?!\1).)*?\1/g, ""));
  }
  return out.join("\n");
}

function markdownLinks(content) {
  const cleaned = stripMarkdownCode(content);
  return [...cleaned.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)].map(
    (match) => match[1].split("#")[0],
  );
}

function isForbiddenEvidenceTarget(target) {
  return /(?:^|[/])(?:\.tasks|\.scenario-runs)(?:[/]|$)/.test(target);
}

async function checkReference(target, source, kind) {
  if (
    !target ||
    target.startsWith("#") ||
    /^(?:https?:|mailto:|app:|<|RUN-|~\/)/.test(target)
  )
    return;
  if (target.includes("...") || target.includes("<")) return;
  if (isForbiddenEvidenceTarget(target)) {
    if (kind === "markdown")
      record(
        `ignored run directory used as durable reference: ${source} -> ${target}`,
        source,
      );
    return;
  }
  const candidate =
    kind === "frontmatter" ||
    target.startsWith(".memory-bank/") ||
    target.startsWith("memory-bank/")
      ? resolve(root, target.replace(/^memory-bank\//, ".memory-bank/"))
      : resolve(dirname(resolve(root, source)), target);
  const rel = relative(root, candidate);
  if (rel.startsWith("..") || isAbsolute(rel) || rel.includes(`..${sep}`))
    return;
  try {
    await access(candidate);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    record(`broken ${kind} reference: ${source} -> ${target}`, source);
  }
}
