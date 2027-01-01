# Database

SQLite file `data/app/app.db` (`LWD_DATA` moves the folder). Schema: `SCHEMA` in `api/store.py`,
created with `CREATE TABLE IF NOT EXISTS` at start. WAL mode, foreign keys on.

| Table | Columns | Notes |
| --- | --- | --- |
| `users` | `id, email UNIQUE, name, password_hash, is_verified, created` | `scrypt` password hash |
| `auth_tokens` | `id, user_id -> users, token_hash, kind, expires_at, used, attempts, created` | SHA-256 hashed 6-digit OTP (`verify` or `reset`) |
| `sessions` | `id, user_id -> users, token_hash UNIQUE, expires_at, created` | SHA-256 hashed HttpOnly cookie token |
| `projects` | `id, name, user_id -> users, created` | scoped to owning user |
| `geometries` | `id, project_id -> projects, name, path, sha256, profile, created` | `path` is an **absolute** path to the stored STEP; `profile` is `PartProfile.to_json()` |
| `setups` | `id, geometry_id -> geometries, settings, created` | `settings` is JSON, the engine setup dictionary |
| `runs` | `id, setup_id -> setups, mode, status, stage, progress, error, cancel, created, finished` | see below |

`mode`: `baseline`, `optimize`, `search`, `optimize_ai`.
`status`: `queued` -> `running` -> `done` | `failed` | `cancelled`.
`stage`: `queued`, `mesh`, `baseline`, `optimize`, `rebuild`, `verify`, `checks`, `trial`, `report`, `done`.

Results are files in `data/app/runs/<id>/`, not database rows.

## Migrations

Versioned via `PRAGMA user_version` in `api/store.py` (`SCHEMA_VERSION = 1`). Migration v1 creates
`users`, `auth_tokens`, `sessions` and adds `projects.user_id` if missing. Covered by
`tests/test_auth.py::test_migration_upgrades_legacy_schema`.

## Known problem

Because `geometries.path` is absolute, moving the repository or data folder breaks new actions on
old geometries (KNOWN_ISSUES K-03).
