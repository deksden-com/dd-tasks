# dd-tasks

`dd-tasks` is a small team task tracker built with TypeScript, Hono, Drizzle ORM, PostgreSQL, React, Vite, Tailwind CSS, Vitest, and Playwright. It also serves as the reference target project for `dd-flow` v3 workflows and `dd-eval` v3 benchmarks.

## Stack & Structure

- `apps/api`: Hono HTTP API + PostgreSQL via Drizzle ORM and SQL migrations
- `apps/web`: React + Vite + Tailwind CSS SPA + Playwright browser suite
- `docker-compose.yml`: local PostgreSQL 16 on `127.0.0.1:55433`

## Checkpoint Contract

Accepted milestones are tagged as immutable annotated Git tags (`v3-cp-NN-<milestone>`). External evals clone a specific checkpoint ref, so code, tests, migrations, and `.memory-bank/` docs must always agree at each checkpoint and never include eval spoilers.

## Local PostgreSQL Lifecycle

- Start PostgreSQL before running DB-backed tests, migrations, or evals:
  `docker compose up -d --wait postgres`
- Always stop it immediately after local dev, DB checks, or eval matrices finish so no container idles in the background:
  `docker compose down`
- Never stop a host-managed PostgreSQL container from inside an isolated test invocation or parallel worktree while sibling runs may still use `127.0.0.1:55433`.
