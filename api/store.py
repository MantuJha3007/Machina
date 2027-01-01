"""SQLite storage shared by the API and the worker, with versioned migrations."""
import json
import os
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCHEMA_VERSION = 1


def data_dir() -> Path:
    d = Path(os.environ.get("LWD_DATA", ROOT / "data" / "app"))
    d.mkdir(parents=True, exist_ok=True)
    return d


BASE_SCHEMA = """
CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY, name TEXT NOT NULL, created REAL);
CREATE TABLE IF NOT EXISTS geometries(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL
  REFERENCES projects(id), name TEXT, path TEXT, sha256 TEXT, profile TEXT, created REAL);
CREATE TABLE IF NOT EXISTS setups(id INTEGER PRIMARY KEY, geometry_id INTEGER NOT NULL
  REFERENCES geometries(id), settings TEXT NOT NULL, created REAL);
CREATE TABLE IF NOT EXISTS runs(id INTEGER PRIMARY KEY, setup_id INTEGER NOT NULL
  REFERENCES setups(id), mode TEXT, status TEXT, stage TEXT, progress TEXT, error TEXT,
  cancel INTEGER DEFAULT 0, created REAL, finished REAL);
"""

MIGRATION_V1 = """
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  is_verified INTEGER NOT NULL DEFAULT 0,
  created REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS auth_tokens(
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  kind TEXT NOT NULL,
  expires_at REAL NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  created REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auth_tokens_user_kind ON auth_tokens(user_id, kind);
CREATE TABLE IF NOT EXISTS sessions(
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at REAL NOT NULL,
  created REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
"""


@contextmanager
def db():
    con = sqlite3.connect(data_dir() / "app.db", timeout=30)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys=ON")
    con.execute("PRAGMA journal_mode=WAL")
    try:
        with con:
            yield con
    finally:
        con.close()


def _migrate(con: sqlite3.Connection) -> None:
    version = con.execute("PRAGMA user_version").fetchone()[0]
    if version < 1:
        con.executescript(MIGRATION_V1)
        cols = {row[1] for row in con.execute("PRAGMA table_info(projects)")}
        if "user_id" not in cols:
            con.execute("ALTER TABLE projects ADD COLUMN user_id INTEGER REFERENCES users(id)")
        con.execute("CREATE INDEX IF NOT EXISTS idx_projects_user ON projects(user_id)")
        con.execute(f"PRAGMA user_version={SCHEMA_VERSION}")


def init():
    with db() as con:
        con.executescript(BASE_SCHEMA)
        _migrate(con)


def insert(table: str, **fields) -> int:
    fields.setdefault("created", time.time())
    keys = ", ".join(fields)
    with db() as con:
        cur = con.execute(
            f"INSERT INTO {table}({keys}) VALUES({', '.join('?' * len(fields))})",
            [json.dumps(v) if isinstance(v, (dict, list)) else v for v in fields.values()],
        )
        return cur.lastrowid


def get(table: str, ident: int):
    with db() as con:
        row = con.execute(f"SELECT * FROM {table} WHERE id=?", (ident,)).fetchone()
    return dict(row) if row else None


def run_dir(run_id: int) -> Path:
    return data_dir() / "runs" / str(run_id)
