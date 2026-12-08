---
summary: "Операционный контур dd-tasks: жизненный цикл PostgreSQL 16 (порт 55433), изолированный test-helper и канонические проверки."
kind: policy
status: active
code:
  - package.json
  - docker-compose.yml
  - apps/api/scripts/with-test-db.ts
  - apps/web/playwright.config.ts
---

# Операционный контур и проверки

## Локальный PostgreSQL и изоляция тестов

- Локальный PostgreSQL 16 запускается из `docker-compose.yml` на loopback-адресе `127.0.0.1:55433` (`POSTGRES_DB=dd_tasks_local`, пользователь `dd_tasks`).
- Поднимайте контейнер только на время локальной разработки, DB-тестов или прогона эвалов (`docker compose up -d --wait postgres`) и **всегда останавливайте его сразу после завершения работы** (`docker compose down` или `docker compose stop postgres`), чтобы он не оставался работать вхолостую.
- Не останавливайте управляемый хостом контейнер PostgreSQL изнутри отдельного изолированного запуска тестов или параллельного worktree/ячейки эвала, пока другие параллельные прогоны могут использовать `127.0.0.1:55433`.
- Хелпер `apps/api/scripts/with-test-db.ts` создаёт для каждого запуска уникальную временную БД `dd_tasks_test_<8hex>` (админ-URL `DD_TASKS_TEST_ADMIN_URL` допускается только на loopback), прогоняет SQL-миграции, при флаге `--with-servers` выделяет свободные эфемерные порты для API и Vite SPA (`PLAYWRIGHT_BASE_URL`), а в `finally` (и по `SIGINT`/`SIGTERM`) гасит дочерние серверы и удаляет временную БД.

## Канонические проверки

- Без БД: `pnpm run format:check`, `pnpm run lint`, `pnpm run typecheck`, `pnpm run test:web`, `pnpm run build`, `mb-lint --root . --profile v3 --strict`.
- С запущенным PostgreSQL: `pnpm run test:api` (`@dd-tasks/api` Vitest с реальной БД) и `pnpm run test:browser` (Playwright headless Chromium против изолированных API + Web серверов).
