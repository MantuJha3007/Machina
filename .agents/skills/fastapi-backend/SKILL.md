---
name: fastapi-backend
description: Change HTTP endpoints, validation, SQLite storage or the worker.
---

# fastapi-backend

## When to use
API, database or job work (T-03, T-04, T-09, T-10).

## Files
`api/app.py`, `api/store.py`, `worker/main.py`, `tests/test_api.py`

## Concepts and conventions
Settings model forbids unknown keys; setup validated by building the model; run states queued/running/done/failed/cancelled; paths never come from client names.

## Workflow
1. Write a TestClient test first
2. Change endpoint and API_REFERENCE.md
3. Add a migration if the schema changes
4. Run API and frontend-integration tests

## Avoid
Long computation in a request; binding to 0.0.0.0; adding a second queue; schema change without migration.

## Tests and acceptance
`tests/test_api.py`, `tests/test_frontend_integration.py` pass.

## Expected output
Endpoint with documented request, response and errors.
