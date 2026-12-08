---
summary: "Архитектура dd-tasks: монорепозиторий apps/api (Hono + Drizzle + postgres) и apps/web (React 19 + Vite + Tailwind), модель сессий, схема 0001_core + 0002_task_priority и маршруты домена."
kind: concept
status: active
code:
  - apps/api/src/app.ts
  - apps/api/src/server.ts
  - apps/api/src/db/index.ts
  - apps/api/src/db/schema.ts
  - apps/api/src/db/migrate.ts
  - apps/api/drizzle/0001_core.sql
  - apps/api/drizzle/0002_task_priority.sql
  - apps/api/src/auth/password.ts
  - apps/api/src/auth/session.ts
  - apps/api/src/errors.ts
  - apps/api/src/validation.ts
  - apps/api/src/routes/access.ts
  - apps/api/src/routes/auth.ts
  - apps/api/src/routes/workspaces.ts
  - apps/api/src/routes/projects.ts
  - apps/api/src/routes/tasks.ts
  - apps/web/src/App.tsx
  - apps/web/src/api.ts
  - apps/web/src/LoginPage.tsx
  - apps/web/src/WorkspaceApp.tsx
  - apps/web/src/TasksPanel.tsx
  - apps/web/vite.config.ts
---

# Архитектура системы

Проект организован как `pnpm` workspace из двух приложений (`apps/*`) с минимальными зависимостями:

- **`apps/api` (`@dd-tasks/api`)**: HTTP-слой на Hono (`src/app.ts`) и точка запуска Node-сервера (`src/server.ts`, `@hono/node-server`). Работа с PostgreSQL идёт через `postgres` (`postgres.js`) и Drizzle ORM (`src/db/schema.ts`, `src/db/index.ts`).
- **Миграции (`apps/api/drizzle/*.sql`)**: детерминированные SQL-файлы в алфавитном порядке (`0000_init.sql`, `0001_core.sql`, `0002_task_priority.sql`), выполняются идемпотентно функцией `runMigrations` внутри транзакции с учётом в таблице `_schema_migrations`.
- **`apps/web` (`@dd-tasks/web`)**: React 19 + TypeScript + Vite 6 + Tailwind CSS v4 SPA. В dev/test проксирует `/api` на адрес `API_URL` (`vite.config.ts`), не хранит секретов и полагается на API как на единый источник истины.
- **Единый формат ошибок API**: все ошибки возвращаются в JSON-конверте `{ error: { code, message } }` (`HttpError` из `src/errors.ts`, обработчик `onError` в `src/app.ts`; прочие исключения — `500 INTERNAL_ERROR`).

## Схема данных (`0001_core.sql`, `0002_task_priority.sql`)

- `users` — `email` хранится нормализованным (`lower(btrim(email))`, CHECK-ограничение) и уникален; `password_hash`.
- `sessions` — `user_id` (каскадное удаление), уникальный `token_hash`, `expires_at`.
- `workspaces` и `workspace_members` — составной ключ `(workspace_id, user_id)`, `role` ограничен значениями `owner`/`member`.
- `projects` — `workspace_id`, `name`, `archived_at` (`NULL` — активный проект), `created_at`/`updated_at`.
- `tasks` — `project_id`, `title`, `description` (nullable), `priority TEXT NOT NULL DEFAULT 'medium'` с CHECK-ограничением `tasks_priority_check` (`low`|`medium`|`high`; добавлено миграцией `0002_task_priority.sql`, существующие строки получают `medium`), `created_at`/`updated_at`.

## Аутентификация и сессии

- **Пароли** (`src/auth/password.ts`): `scrypt` со случайной 16-байтной солью и 64-байтным ключом, формат хранения `scrypt$<saltHex>$<hashHex>`, сравнение через `timingSafeEqual`. Для неизвестного email вход проверяется против фиктивного хэша, чтобы время ответа совпадало с веткой неверного пароля; тело ответа `401` в обоих случаях одинаково.
- **Сессии** (`src/auth/session.ts`): токен — 32 случайных байта в base64url; в `sessions.token_hash` хранится только `sha256(token)` в hex, TTL 30 дней, просроченные сессии считаются отсутствующими.
- **Cookie `dd_session`**: `HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000`. Атрибут `Secure` добавляется только при `COOKIE_SECURE=1` (в dev/test не используется). Выход удаляет строку сессии и очищает cookie (`Max-Age=0`), операция идемпотентна.
- **Guard `requireUser(sql)`** подключается к каждому защищённому маршруту как аргумент обработчика, никогда через `use()`: так неизвестные пути доходят до `notFound`, а публичные маршруты остаются публичными.

## Маршруты API

Все фабрики маршрутов монтируются в `src/app.ts` под префиксом `/api`:

- `routes/auth.ts` — `/auth/register`, `/auth/login`, `/auth/logout`, `/auth/me`.
- `routes/workspaces.ts` — список/создание workspace, чтение workspace, участники (список и добавление — только `owner`), список/создание проектов workspace.
- `routes/projects.ts` — переименование, `archive` и `restore` проекта (только `owner`, архивирование и восстановление идемпотентны; переименование разрешено и для архивного проекта).
- `routes/tasks.ts` — `/projects/:projectId/tasks` (список разрешён и для архивного проекта, создание) и `/tasks/:taskId` (изменение, удаление). Проверка архивности повторяется в SQL-условии `archived_at IS NULL`, чтобы закрыть гонку «проверка → запись».
- `routes/access.ts` — `requireMembership`, `loadProjectForUser`, `loadTaskForUser`: доступ к проекту, задаче и участникам всегда разрешается через JOIN с `workspace_members` по `user_id` вызывающего. Отсутствующий ресурс, чужой workspace и некорректный UUID в пути неотличимы — `404 NOT_FOUND`.

**Порядок проверок** для каждого защищённого маршрута: `401 UNAUTHORIZED` → `404 NOT_FOUND` → `403 FORBIDDEN` (действие только для `owner`) → `400 VALIDATION_ERROR` → `409 CONFLICT`. Для добавления участника: `401` → `404` (workspace) → `403` → `400` → `404` (пользователь не зарегистрирован) → `409` (уже участник).

## Веб-клиент

- **Маршрутизация** (`App.tsx`): только `/login` и `/`, навигация через `history.pushState` с обработкой `popstate`. При загрузке вызывается `GET /api/auth/me`: аноним на `/` перенаправляется на `/login`, авторизованный пользователь на `/login` — на `/`. Заголовок `dd-tasks` и бейдж `health-status` присутствуют на всех страницах.
- **`api.ts`** — типизированный клиент (`ApiError`, функции auth/workspace/member/project/task) с `credentials: "same-origin"` и JSON-телами.
- **Компоненты**: `LoginPage.tsx` (вход и регистрация, ошибки в `role="alert"`), `WorkspaceApp.tsx` (переключатели workspace и проекта, участники, управление проектами для `owner`), `TasksPanel.tsx` (CRUD задач, селекты приоритета `Task priority` / `Edit priority`, текст `Priority: <Level>` у каждой задачи, баннер архивного проекта, кнопки `Edit task <title>` / `Delete task <title>`).
- Вёрстка мобильная по умолчанию: контейнеры `w-full min-w-0`, без горизонтального переполнения на ширине 390px.
