---
summary: "Дорожная карта dd-tasks v3: последовательность неизменяемых чекпоинтов от skeleton к продуктовой функциональности."
kind: plan
status: active
code:
  - .mb-lint.json
  - .memory-bank/index.md
---

# Дорожная карта `dd-tasks`

1. **`v3-cp-00-initial`**: чистый стартовый каркас монорепозитория без Memory Bank (база для проверки инициализации `mb-init`).
2. **`v3-cp-01-foundation`** *(текущий)*: минимальный рабочий стек (Hono + Drizzle + PostgreSQL + React/Vite/Tailwind + изолированный `with-test-db.ts` + MBB v3).
