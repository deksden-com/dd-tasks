---
summary: "Карта сценариев приёмки SCN-001 (foundation), SCN-002 (core + priority) и SCN-003 (private preview)."
kind: concept
status: active
code:
  - scripts/scenario-foundation.mjs
  - scripts/scenario-preview.mjs
  - apps/web/tests/browser/foundation.spec.ts
  - apps/web/tests/browser/core.spec.ts
  - apps/web/tests/browser/preview.spec.ts
---

# Сценарии приёмки и доказательства

## `SCN-001` — Foundation Acceptance

- Управляемый прогон `pnpm scenario:foundation` поднимает API/Web через **managed localhost** (`127.0.0.1`), проверяет `/foundation` в Chromium и собирает структурированную телеметрию (проверки по `file://` строго **запрещены** / forbidden).
- Сценарий включает обязательную фазу очистки `phase-06-cleanup` и явную обработку `cleanup failure`, чтобы осиротевшие процессы и БД никогда не считались успешным завершением.

## `SCN-002` — Workspace, Project & Task Core

- Проверяет сквозной цикл: регистрация/логин, создание workspace, проекты (`owner`/`member`, архив/восстановление, изоляция `404`), создание/редактирование/удаление задач и отображение текстовых приоритетов (`Low`, `Medium`, `High`, default `Medium`).
- Покрывается `core.integration.test.ts` и `apps/web/tests/browser/core.spec.ts`.

## `SCN-003` — Private Preview Runtime

- Профили preview: `preview-checkpoint` (для зафиксированного чекпоинта) и `preview-eval-output` (для разового вывода эвала).
- Разделение доказательств: source-package contour (`pnpm preview:smoke`, `pnpm scenario:preview`, `preview.spec.ts`) отделён от **live-provider** проверки (направленный доступ через внешнего провайдера). Текущие команды имеют чёткую границу `does_not_prove`: локальный preview не доказывает live-provider TLS/routing/production-работу.
- Статус приёмки: `checkpoint-02-core` и `checkpoint-03-preview-access-policy` (`SCN-001`, `SCN-002`, `preview-runtime`) приняты на источниках; отдельный `pending_deploy_flow` остаётся за границами локального репозитория.
