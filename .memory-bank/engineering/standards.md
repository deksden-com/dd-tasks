---
summary: "Инженерные стандарты dd-tasks: TypeScript strict, Biome, конвенции errors.ts/validation.ts, парсинг query Hono, точные Playwright-локаторы и гигиена Memory Bank."
kind: policy
status: active
code:
  - biome.json
  - apps/api/tsconfig.json
  - apps/api/src/errors.ts
  - apps/api/src/validation.ts
  - apps/web/tsconfig.json
  - apps/web/tsconfig.browser.json
---

# Стандарты разработки

- Код пишется на строгом TypeScript (`strict: true`), форматируется и линтится через Biome (`biome check .`, `biome lint .`, двойные кавычки, 2 пробела, обязательная точка с запятой, без неиспользуемых импортов и переменных).
- Юнит-логику проверяют через Vitest, работу с PostgreSQL и HTTP-контрактами — через API-интеграционные тесты поверх реальной БД, а пользовательские потоки — через Playwright (один воркер `workers: 1`).

## Ошибки и валидация API

- Ошибки бросаются только через фабрики из `apps/api/src/errors.ts` (`notFound`, `unauthorized`, `forbidden`, `conflict`, `validation`), которые создают `HttpError` с кодами `NOT_FOUND`, `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `VALIDATION_ERROR`; ответ формирует общий `onError`.
- Валидация ручная, в `apps/api/src/validation.ts`: тело читается через `readJsonObject` (требует `Content-Type: application/json`, иначе `400`; тело — только JSON-объект), лишние ключи отклоняются `assertOnlyKeys`, поля разбираются `parseEmail`, `parsePassword`, `parseName`, `parseTitle`, `parseDescription`, `parsePriority` (только точные строки `low`/`medium`/`high`, без trim и смены регистра). Пустое или пробельное `description` сохраняется как `null`.
- UUID в параметрах пути проверяются `isUuid` до запроса в БД: некорректный UUID даёт `404`, а не `500`.
- Доступ к ресурсам workspace проверяется только через хелперы `routes/access.ts` (JOIN с членством вызывающего) с соблюдением порядка проверок `401 → 404 → 403 → 400 → 409` (см. [архитектуру](../system/architecture.md)).

## Hono и postgres.js

- При добавлении/изменении query-параметров в Hono, если контракт требует **отклонять повторяющиеся параметры** (`?x=a&x=b`), необходимо считывать `c.req.queries(name)` (возвращает `string[]`), а не `c.req.query(name)` (который молча берёт только первое значение).
- При работе с `postgres.js` (tagged template ``sql`...` ``) нельзя передавать `undefined` как SQL-параметр: опциональные фильтры собираются явными условными фрагментами запроса.

## Лейблы и локаторы UI

- Тексты лейблов и имён кнопок UI фиксированы контрактом (`Email`, `Password`, `Active workspace`, `Task title`, `Task priority`, `Edit priority`, `Edit task <title>` и т. д.); новый лейбл не должен быть подстрокой существующего без явной причины.
- В Playwright-тестах (`apps/web/tests/browser/*.spec.ts`) и юнит-тестах веба каждый `getByLabel`/`getByRole` с именем использует `{ exact: true }`: по умолчанию локаторы ищут подстроку, и пары вроде `Edit task X` / `Edit title` или `Add task` / `Add member` иначе конфликтуют в strict mode. После изменения тестов проверяется сборка `pnpm --filter @dd-tasks/web exec tsc -p tsconfig.browser.json --noEmit` (а также `pnpm run typecheck` и `pnpm run test:browser`).

## Memory Bank

- Документы `.memory-bank/` обновляются в том же коммите вместе с изменением кода и не содержат сырых логов или листингов — только `code:`-указатели и ссылки на сценарии.
