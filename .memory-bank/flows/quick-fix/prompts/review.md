# Stage: Quick Review (Read-Only, `dd-tasks`)

Critically review the changes produced in the `fix` stage against the task description and `dd-tasks` standards (TypeScript strictness, accessible native controls, no unrelated churn).

Write `<workDir>/review.json` (do NOT modify repository files):
```json
{
  "verdict": "approve",
  "summary": "Short review verdict",
  "findings": []
}
```
Use `"verdict": "request_changes"` only if there is a concrete bug, missing regression test, or lint/a11y violation.
