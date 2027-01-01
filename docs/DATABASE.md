# Database

SQLite file `data/app/app.db` (`LWD_DATA` moves the folder). Schema: `SCHEMA` in `api/store.py`,
created with `CREATE TABLE IF NOT EXISTS` at start. WAL mode, foreign keys on.

| Table | Columns | Notes |
| --- | --- | --- |
| `projects` | `id, name, created` | |
| `geometries` | `id, project_id -> projects, name, path, sha256, profile, created` | `path` is an **absolute** path to the stored STEP; `profile` is `PartProfile.to_json()` |
| `setups` | `id, geometry_id -> geometries, settings, created` | `settings` is JSON, the engine setup dictionary |
| `runs` | `id, setup_id -> setups, mode, status, stage, progress, error, cancel, created, finished` | see below |

`mode`: `baseline`, `optimize`, `search`, `optimize_ai`.
`status`: `queued` -> `running` -> `done` | `failed` | `cancelled`.
`stage`: `queued`, `mesh`, `baseline`, `optimize`, `rebuild`, `verify`, `checks`, `trial`, `report`, `done`.

Results are files in `data/app/runs/<id>/`, not database rows.

## Migrations

There are none. `CREATE TABLE IF NOT EXISTS` does not alter existing tables. Before changing the
schema, add a versioned migration (for example using `PRAGMA user_version`) with a test that
upgrades a database made by the old schema.

## Known problem

Because `geometries.path` is absolute, moving the repository or data folder breaks new actions on
old geometries (KNOWN_ISSUES K-03).
