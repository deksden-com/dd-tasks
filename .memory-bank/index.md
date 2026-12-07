---
summary: "Рабочий вход в Банк памяти проекта dd-tasks (MBB v3) и навигация по докам и v3-флоу."
kind: index
status: active
code:
  - README.md
  - package.json
---

# Банк памяти `dd-tasks`

`dd-tasks` — компактный командный трекер задач на TypeScript (React/Vite SPA + Hono API + PostgreSQL/Drizzle), используемый как реальный продукт и стенд для оценки AI-агентов в `dd-eval`. Базовый срез включает `checkpoint-02-core`, `checkpoint-03-preview-access-policy` и приоритеты задач (`Low` / `Medium` / `High`).

## Разделы

- [Обзор продукта и доменная модель](product/overview.md) — акторы (`owner`, `member`), изоляция workspace, сущности и приоритет задач.
- [Системная архитектура](system/architecture.md) — HTTP API, сессии в PostgreSQL, миграции и one-port preview.
- [Инженерные стандарты](engineering/standards.md) — правила разработки, API, Web UI, тестов и документации.
- [Операции, профили БД и проверки](operations/runtime-and-checks.md) — профили окружения, изолированный Postgres и ворота проверок.
- [Сценарии приёмки](scenarios/acceptance.md) — контракты `SCN-001`, `SCN-002` и `SCN-003`.
- [Дорожная карта](plans/roadmap.md) — принятый базовый контур и переход на MBB v3 + `dd-flow` v3.

## Процесс разработки (`dd-flow` v3)

Разработка изменений ведётся через v3-оркестратор `dd-flow flow run <flow>` (проектный пакет в `.memory-bank/flows/quick-fix/` и библиотека `dd-memorybank`: `sdlc`, `quick-fix`, `review`, `dreaming`). Рабочие артефакты прогонов хранятся вне репозитория в `~/.dd-flow/runs/`.
