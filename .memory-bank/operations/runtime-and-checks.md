---
summary: "Профили окружения dd-tasks (local/test/preview), изолированный PostgreSQL и канонические команды проверок."
kind: policy
status: active
code:
  - package.json
  - scripts/bootstrap-workspace.sh
  - scripts/quality-runner.mjs
  - scripts/docs-check.mjs
  - docker-compose.yml
  - .memory-bank/engineering/code-check-profile.json
  - Dockerfile
  - compose.preview.yml
---

# Операционный контур и проверки

## Профили и база данных

- Поддерживаются явные профили: `local`, `test`, `preview-checkpoint`, `preview-eval-output`. Деструктивные команды `pnpm db:reset` и `pnpm db:seed` блокируются до обращения к БД при несовпадении профиля или не-loopback базе.
- Локальный и тестовый PostgreSQL работает на loopback-порту `55433`. Команды `pnpm test`, `pnpm test:unit`, `pnpm test:integration`, `pnpm test:api-contract` и `pnpm test:browser` изолируют каждую прогонку через `scripts/test-runner.mjs` и создают свежую БД на вызов.
- Поднимайте локальный PostgreSQL (`docker compose up -d --wait postgres` или `pnpm bootstrap`) только на время сессии локальной разработки, DB-проверок или прогона эвалов и **всегда останавливайте его сразу после завершения работы** (`docker compose down` или `docker compose stop postgres`), когда БД больше не нужна, чтобы контейнер не оставался работать вхолостую.
- Не останавливайте управляемый хостом контейнер PostgreSQL изнутри отдельного изолированного запуска тестов или параллельного worktree/ячейки эвала, пока другие параллельные прогоны могут использовать `127.0.0.1:55433`.

## Канонические команды

- `pnpm bootstrap` (`scripts/bootstrap-workspace.sh`): проверка Node >= 22, pnpm >= 10, `pnpm install`, `pnpm rebuild esbuild` и проверка бинарников `esbuild`/`biome`/`vitest`/`rollup`, поднятие `postgres` в Docker Compose и ожидание `pg_isready`.
- Быстрые source-проверки (без БД): `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test:web`, `pnpm build`, `pnpm docs:check`, `mb-lint --root . --profile v3 --strict` (или `node ../dd-memorybank/tools/mb-lint/cli.mjs . --strict`).
- Полные ворота качества (требуют запущенный PostgreSQL): `pnpm quality` (`format`, `lint`, `typecheck`, `api-unit`, `web-unit`, `integration`, `build`, `value-absence`), `pnpm db:check -- --profile local`, `pnpm test:browser`, `pnpm preview:smoke -- --profile preview-checkpoint --run-id <id>`, `pnpm scenario:preview`.
- Конфигурация алиасов проверок для раннера хранится в `.memory-bank/engineering/code-check-profile.json`.

## Ограничения доказательности

Локальные и preview-проверки доказывают только поведение собранного исходного пакета (`source-package`); они не являются доказательством CI/CD, Exe.dev-деплоя или production-работы.
