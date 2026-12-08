# Stage: Review (`dd-tasks`)

Audit the uncommitted or committed fix diff strictly against `.memory-bank/engineering/standards.md`, security/tenant isolation invariants, and regression test coverage.

Write `<workDir>/output.json` with `{ "status": "ok", "outcome": "pass", "findings": [] }` if clean, or `{ "status": "ok", "outcome": "revise", "findings": ["..."] }` with concrete blocking defects.
