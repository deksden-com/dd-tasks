---
summary: "Инженерные стандарты dd-tasks: TypeScript strict, Biome, парсинг query Hono, strict Playwright-локаторы и гигиена Memory Bank."
kind: policy
status: active
code:
  - biome.json
  - apps/api/tsconfig.json
  - apps/web/tsconfig.json
  - apps/web/tsconfig.browser.json
---

# Стандарты разработки

- Код пишется на строгом TypeScript (`strict: true`), форматируется и линтится через Biome (`biome check .`, `biome lint .`, двойные кавычки, 2 пробела, обязательная точка с запятой, без неиспользуемых импортов и переменных).
- Юнит-логику проверяют через Vitest, работу с PostgreSQL и HTTP-контрактами — через API-интеграционные тесты поверх реальной БД, а пользовательские потоки — через Playwright (один воркер `workers: 1`).
- При добавлении/изменении query-параметров в Hono, если контракт требует **отклонять повторяющиеся параметры** (`?x=a&x=b`), необходимо считывать `c.req.queries(name)` (возвращает `string[]`), а не `c.req.query(name)` (который молча берёт только первое значение).
- При работе с `postgres.js` (tagged template ``sql`...` ``) нельзя передавать `undefined` как SQL-параметр: опциональные фильтры собираются явными условными фрагментами запроса.
- В Playwright-тестах (`apps/web/tests/browser/*.spec.ts`) локаторы работают в strict mode с substring matching по умолчанию (например, `getByLabel("Title")`): при добавлении нового `<label>`, содержащего подстроку существующего лейбла (например, `"Filter by title"`), нужно обновлять существующие селекторы на `{ exact: true }` и проверять сборку `pnpm --filter @dd-tasks/web exec tsc -p tsconfig.browser.json --noEmit` (а также `pnpm run typecheck` и `pnpm run test:browser`).
- Документы `.memory-bank/` обновляются в том же коммите вместе с изменением кода и не содержат сырых логов или листингов — только `code:`-указатели и ссылки на сценарии.
