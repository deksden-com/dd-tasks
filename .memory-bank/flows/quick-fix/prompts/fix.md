# Stage: Quick Fix (`dd-tasks`)

Apply the smallest, cleanest change in `workspace` for the requested task, matching `dd-tasks` TypeScript, Hono, React, and accessibility conventions, together with focused Vitest regression test(s).

## Rules
1. Inspect the relevant source files and `.memory-bank/` first; do not speculate.
2. If `state.lastReviewFindings` has items from a previous review round, address all of them.
3. Keep the diff tightly scoped, ensure `pnpm run lint`, `pnpm run typecheck`, `pnpm run test:web`, and `pnpm run docs:check` pass (if dependencies are missing in an isolated worktree, verify syntax/run `pnpm install --offline --frozen-lockfile --ignore-scripts`).
4. Write `<workDir>/output.json` with `{ "status": "ok", "summary": "<root cause/change and checks>" }`.
