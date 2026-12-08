---
summary: "Архитектура dd-tasks: монорепозиторий apps/api (Hono + Drizzle + postgres) и apps/web (React 19 + Vite + Tailwind)."
kind: concept
status: active
code:
  - apps/api/src/app.ts
  - apps/api/src/server.ts
  - apps/api/src/db/index.ts
  - apps/api/src/db/schema.ts
  - apps/api/src/db/migrate.ts
  - apps/web/src/App.tsx
  - apps/web/vite.config.ts
---

# Архитектура системы

Проект организован как `pnpm` workspace из двух приложений (`apps/*`) с минимальными зависимостями:

- **`apps/api` (`@dd-tasks/api`)**: HTTP-слой на Hono (`src/app.ts`) и точка запуска Node-сервера (`src/server.ts`, `@hono/node-server`). Работа с PostgreSQL идёт через `postgres` (`postgres.js`) и Drizzle ORM (`src/db/schema.ts`, `src/db/index.ts`).
- **Миграции (`apps/api/drizzle/*.sql`)**: детерминированные SQL-файлы в алфавитном порядке (`0000_init.sql`, ...), выполняются идемпотентно функцией `runMigrations` внутри транзакции с учётом в таблице `_schema_migrations`.
- **`apps/web` (`@dd-tasks/web`)**: React 19 + TypeScript + Vite 6 + Tailwind CSS v4 SPA (`src/App.tsx`). В dev/test проксирует `/api` на адрес `API_URL` (`vite.config.ts`), не хранит секретов и полагается на API как на единый источник истины.
- **Единый формат ошибок API**: все ошибки возвращаются в JSON-конверте `{ error: { code, message } }`.
