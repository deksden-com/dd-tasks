---
summary: "Сценарии приёмки dd-tasks: базовый сценарий SCN-001 (API + SPA health check)."
kind: detail
status: active
code:
  - apps/api/tests/health.test.ts
  - apps/web/src/App.test.tsx
  - apps/web/tests/browser/health.spec.ts
---

# Сценарии приёмки

## `SCN-001`: Стартовая работоспособность (`foundation`)

1. API-запрос `GET /api/health` выполняет проверку `SELECT 1` в PostgreSQL и возвращает HTTP `200` с `{ ok: true, db: "connected" }`.
2. Несуществующий маршрут возвращает HTTP `404` с единым форматом ошибки `{ error: { code: "NOT_FOUND", message } }`.
3. Веб-страница `/` рендерит заголовок `dd-tasks`, запрашивает `/api/health` через прокси и отображает статус `connected` в реальном браузере (`health.spec.ts`).
