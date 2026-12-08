---
summary: "Дорожная карта dd-tasks v3: последовательность неизменяемых чекпоинтов от skeleton до продуктовых фич."
kind: plan
status: active
code:
  - .mb-lint.json
  - .memory-bank/index.md
---

# Дорожная карта `dd-tasks`

1. **`v3-cp-00-initial`**: чистый стартовый каркас монорепозитория без Memory Bank (база для проверки инициализации `mb-init`).
2. **`v3-cp-01-foundation`**: минимальный рабочий стек (Hono + Drizzle + PostgreSQL + React/Vite/Tailwind + изолированный `with-test-db.ts` + MBB v3).
3. **`v3-cp-02-core`** *(выполнен)*: аккаунты и сессии (`HttpOnly`), workspace с изоляцией `owner`/`member`, жизненный цикл проектов и CRUD задач.
4. **`v3-cp-03-task-priority`** *(текущий)*: обязательный приоритет задач (`low | medium | high`) с миграцией PostgreSQL, валидацией API, UI и E2E-тестами.
