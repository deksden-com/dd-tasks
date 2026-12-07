---
summary: "Архитектура dd-tasks: React/Vite SPA, Hono API, PostgreSQL/Drizzle, авторизация, миграции и one-port preview."
kind: concept
status: active
code:
  - apps/api/src/app.ts
  - apps/api/src/auth/password.ts
  - apps/api/src/auth/session.ts
  - apps/api/src/core/service.ts
  - apps/api/src/db/schema.ts
  - apps/api/src/db/migrations.ts
  - apps/api/src/db/fixtures.ts
  - apps/api/src/db/runtime-profile.ts
  - apps/api/src/db/readiness.ts
  - apps/api/src/runtime.ts
  - apps/api/src/server.ts
  - apps/web/src/product/api.ts
  - apps/web/src/product/ProductApp.tsx
  - apps/web/src/product/AuthScreen.tsx
  - Dockerfile
  - compose.preview.yml
---

# Системная архитектура

Система состоит из клиентского приложения на React/Vite (`apps/web`), HTTP API на Hono (`apps/api`) и PostgreSQL с Drizzle ORM.

## Слои и контракты

- **Аутентификация и сессии**: непрозрачный токен в cookie (`HttpOnly`, `SameSite=Lax`), в БД сохраняется только SHA-256 хеш. На каждом запросе проверяются отзыв и срок действия сессии.
- **Изоляция и целостность**: каждый продуктовый маршрут принимает явный `:workspaceId`. `CoreService` проверяет membership, роль `owner` и активность проекта. В PostgreSQL составной внешний ключ `tasks(workspace_id, project_id)` исключает привязку задачи к проекту другого workspace.
- **Миграции и seed**: forward-only SQL-миграции (`apps/api/drizzle/`) применяются транзакционно под advisory lock с проверкой контрольных сумм. Изменение уже применённой миграции отвергается. `reset` и `seed` разрешены только для loopback-профилей `local` и `test`.
- **Публичные ошибки и UI**: ошибки API возвращаются в структурированном JSON (`code`, `message`, `400 VALIDATION_ERROR`, `403`, `404 NOT_FOUND`) без утечки внутренних стеков. Web UI обслуживает `/login`, `/register`, `/workspaces`, проекты, задачи и сохраняет технический маршрут `/foundation`.

## One-port Preview и политика доступа

В режиме preview один собранный процесс Hono обслуживает `/api/*` и статическую Vite SPA на одном порту:
- `/api/health` — liveness; `/api/ready` дополнительно проверяет профиль, контрольные суммы миграций, схему, seed-маркер и digest сборки (`503 NOT_READY` при несоответствии).
- Политика доступа разделена на две оси: `PREVIEW_PROXY_VISIBILITY` (`private | public`) и `PREVIEW_REGISTRATION_MODE` (`closed | open`). По умолчанию локальный режим открыт, hosted preview — `private + closed`; комбинация `public + open` отвергается. `GET /api/config` отдаёт серверный `registration_mode`.
