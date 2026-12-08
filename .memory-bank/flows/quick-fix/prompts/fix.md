# Stage: Quick Fix (`dd-tasks`)

Apply the smallest, cleanest change in `workspace` for the requested task, matching `dd-tasks` TypeScript, Hono, Drizzle, React, and accessibility conventions, together with focused regression test(s).

## Rules
1. Inspect relevant source files and `.memory-bank/` first; do not guess paths or schemas.
2. Address any findings from previous review rounds if present.
3. Verify `pnpm run format:check`, `pnpm run lint`, `pnpm run typecheck`, `pnpm run test:web`, `pnpm run build`, and `mb-lint --root . --profile v3 --strict` (plus `pnpm run test:api` and `pnpm run test:browser` when PostgreSQL is running at `127.0.0.1:55433`).
4. Write `<workDir>/output.json` with `{ "status": "ok", "summary": "<root cause/change and verified checks>" }`.
