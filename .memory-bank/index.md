---
summary: "Карта Memory Bank v3 для dd-tasks: продукт, архитектура, стандарты, операции, сценарии и дорожная карта."
kind: index
status: active
code:
  - package.json
  - README.md
---

# Memory Bank: `dd-tasks`

Единый компактный источник правды о текущем состоянии `dd-tasks`. Каждый документ содержит только проверенные факты, валидируется через `mb-lint --root . --profile v3 --strict` и синхронизируется с кодом в том же коммите.

## Карта документов

- [Продуктовый обзор](product/overview.md) — акторы, границы продукта и текущий срез (`v3-cp-01-foundation`).
- [Архитектура системы](system/architecture.md) — монорепозиторий (`apps/api`, `apps/web`), Hono, Drizzle ORM, PostgreSQL-миграции и Vite SPA.
- [Стандарты разработки](engineering/standards.md) — TypeScript, Biome, правила Hono-параметров, строгие Playwright-локаторы и дисциплина MBB v3.
- [Операционный контур и проверки](operations/runtime-and-checks.md) — жизненный цикл локального PostgreSQL (`55433`), изолированный тест-раннер и канонические команды.
- [Сценарии приёмки](scenarios/acceptance.md) — проверяемые сквозные сценарии (`SCN-001` и последующие).
- [Дорожная карта](plans/roadmap.md) — лестница неизменяемых чекпоинтов `dd-tasks` v3.
