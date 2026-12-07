# Stage: Quick Fix (`dd-tasks`)

Apply the smallest, cleanest change in `workspace` for the requested task, matching `dd-tasks` TypeScript, Hono, React, and accessibility conventions, together with focused regression test(s).

## Rules
1. Inspect the relevant source files and `.memory-bank/` first; do not speculate.
2. If previous review findings were injected into the prompt (or `shared/review/review.json` exists), address all of them cleanly.
3. Keep the diff tightly scoped, ensure `pnpm run format:check`, `pnpm run lint`, `pnpm run typecheck`, `pnpm run test:web`, `pnpm run build`, and `pnpm run docs:check` pass (note: API DB/Playwright tests require PostgreSQL at `127.0.0.1:55433`; state explicitly if Postgres was not running).
4. Write `<workDir>/output.json` with `{ "status": "ok", "summary": "<root cause/change and checks>" }`.
