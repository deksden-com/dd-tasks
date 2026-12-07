# Stage: Quick Review (Read-Only, `dd-tasks`)

Critically review the changes produced in the `fix` stage against the task description and `dd-tasks` standards (TypeScript strictness, accessible native controls, no unrelated churn). Do NOT modify any repository files.

Write `<workDir>/review.json`:
```json
{
  "verdict": "approve",
  "summary": "Short review verdict",
  "findings": []
}
```
When `"verdict": "request_changes"`, list concrete objects in `findings[]`:
`{ "severity": "major", "file": "path/to/file.ts", "summary": "Actionable issue description", "blocking": true }`.
Use `"verdict": "request_changes"` only if there is a concrete bug, missing regression test, or lint/a11y violation.
