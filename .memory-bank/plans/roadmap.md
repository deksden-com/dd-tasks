---
summary: "Дорожная карта dd-tasks: принятый базовый срез и перевод проектных процессов на MBB v3 и dd-flow v3."
kind: plan
status: active
code:
  - .mb-lint.json
  - .memory-bank/index.md
---

# Дорожная карта `dd-tasks`

## Принятый базовый срез

1. `checkpoint-00-initial` / `checkpoint-01-foundation`: базовая инфраструктура, PostgreSQL, изолированные проверки и `/foundation`.
2. `checkpoint-02-core` + `checkpoint-03-preview-access-policy`: аккаунты, сессии, изоляция workspace, CRUD проектов/задач, one-port preview и политика доступа (`private + closed`).
3. `task-priority`: обязательный приоритет задач `Low` / `Medium` / `High` (миграция, API-валидация, UI и тесты).

## Переход на MBB v3 и `dd-flow` v3 (выполнен)

- Банк памяти переведён с legacy MBB v2 на компактный MBB v3 (7 связных документов с 3–4 полями frontmatter и живыми `code:`-указателями, валидация через `mb-lint --root . --profile v3 --strict` или `dd-memorybank/tools/mb-lint` `. --strict`).
- Подключён проектный v3-флоу `.memory-bank/flows/quick-fix/` (плюс совместимость со штатными flow-паками `dd-memorybank`: `sdlc`, `quick-fix`, `review`, `dreaming` через `dd-flow flow run`).
- Дальнейшие продуктовые доработки (включая фильтрацию/сортировку задач и новые фичи) ведутся через `dd-flow` v3 и оцениваются через `dd-eval` v3.
