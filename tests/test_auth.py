"""Auth, OTP, password reset, session isolation, and SQLite migration tests."""
import importlib
import re
import sqlite3

import pytest
from fastapi.testclient import TestClient

from api import store


def _extract_code(body: str) -> str:
    m = re.search(r"\b(\d{6})\b", body)
    assert m, f"No 6-digit code in mail body: {body}"
    return m.group(1)


@pytest.fixture()
def auth_env(tmp_path, monkeypatch):
    monkeypatch.setenv("LWD_DATA", str(tmp_path))
    monkeypatch.setenv("LWD_MAIL_MODE", "console")
    outbox = []
    import api.mailer
    monkeypatch.setattr(
        api.mailer,
        "send_email",
        lambda to, subj, body: (outbox.append({"to": to, "subject": subj, "body": body}) or "console"),
    )
    import api.app
    importlib.reload(api.app)
    return TestClient(api.app.app), outbox, tmp_path


def test_migration_upgrades_legacy_schema(tmp_path, monkeypatch):
    monkeypatch.setenv("LWD_DATA", str(tmp_path))
    db_path = tmp_path / "app.db"
    con = sqlite3.connect(db_path)
    con.executescript(store.BASE_SCHEMA)
    con.execute("INSERT INTO projects(name, created) VALUES('legacy', 1.0)")
    con.commit()
    con.close()

    store.init()
    con = sqlite3.connect(db_path)
    tables = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    cols = {r[1] for r in con.execute("PRAGMA table_info(projects)")}
    ver = con.execute("PRAGMA user_version").fetchone()[0]
    row = con.execute("SELECT name, user_id FROM projects WHERE name='legacy'").fetchone()
    con.close()
    assert {"users", "auth_tokens", "sessions"} <= tables
    assert "user_id" in cols
    assert ver == store.SCHEMA_VERSION
    assert row == ("legacy", None)


def test_register_verify_login_logout_and_reset(auth_env):
    c, outbox, _ = auth_env
    # Protected route requires auth
    assert c.get("/api/projects").status_code == 401
    assert c.get("/api/auth/me").status_code == 401

    # Register
    r = c.post("/api/auth/register", json={"name": "Alice", "email": "Alice@Example.com", "password": "password123"})
    assert r.status_code == 201 and r.json()["email"] == "alice@example.com"
    code = _extract_code(outbox[-1]["body"])

    # Cannot login before verification
    assert c.post("/api/auth/login", json={"email": "alice@example.com", "password": "password123"}).status_code == 403

    # Wrong OTP increments attempts and fails
    assert c.post("/api/auth/verify-email", json={"email": "alice@example.com", "code": "000000" if code != "000000" else "111111"}).status_code == 400

    # Correct OTP verifies and sets session cookie
    r = c.post("/api/auth/verify-email", json={"email": "alice@example.com", "code": code})
    assert r.status_code == 200 and r.json()["user"]["is_verified"] is True
    assert c.get("/api/auth/me").json()["user"]["email"] == "alice@example.com"

    # Duplicate verified registration refused
    assert c.post("/api/auth/register", json={"name": "Alice", "email": "alice@example.com", "password": "password123"}).status_code == 409

    # Logout clears session
    assert c.post("/api/auth/logout").status_code == 200
    assert c.get("/api/auth/me").status_code == 401

    # Forgot + reset password
    r = c.post("/api/auth/forgot-password", json={"email": "alice@example.com"})
    assert r.status_code == 200
    reset_code = _extract_code(outbox[-1]["body"])
    r = c.post("/api/auth/reset-password", json={"email": "alice@example.com", "code": reset_code, "new_password": "newpassword456"})
    assert r.status_code == 200

    assert c.post("/api/auth/login", json={"email": "alice@example.com", "password": "password123"}).status_code == 401
    assert c.post("/api/auth/login", json={"email": "alice@example.com", "password": "newpassword456"}).status_code == 200


def test_user_isolation_and_enrichment(auth_env):
    c, outbox, _ = auth_env

    def make_user(email):
        tc = TestClient(c.app)
        assert tc.post("/api/auth/register", json={"name": "U", "email": email, "password": "password123"}).status_code == 201
        code = _extract_code(outbox[-1]["body"])
        assert tc.post("/api/auth/verify-email", json={"email": email, "code": code}).status_code == 200
        return tc

    a = make_user("a@example.com")
    b = make_user("b@example.com")

    pid = a.post("/api/projects", json={"name": "Alice part"}).json()["id"]
    assert len(a.get("/api/projects").json()) == 1
    assert b.get("/api/projects").json() == []
    assert b.post(f"/api/projects/{pid}/benchmark/bracket").status_code == 404
    assert a.post(f"/api/projects/{pid}/benchmark/bracket").status_code == 201


def test_google_oauth_flow(auth_env, monkeypatch):
    c, _, _ = auth_env
    # Disabled without credentials
    monkeypatch.delenv("GOOGLE_CLIENT_ID", raising=False)
    monkeypatch.delenv("GOOGLE_CLIENT_SECRET", raising=False)
    assert c.get("/api/health").json()["google_oauth"] is False
    assert c.get("/api/auth/google/start", follow_redirects=False).status_code == 503

    # Enabled with credentials
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "test-client-id")
    monkeypatch.setenv("GOOGLE_CLIENT_SECRET", "test-client-secret")
    assert c.get("/api/health").json()["google_oauth"] is True

    start = c.get("/api/auth/google/start", follow_redirects=False)
    assert start.status_code == 302
    assert start.headers["location"].startswith("https://accounts.google.com/o/oauth2/v2/auth?")
    from urllib.parse import parse_qs, urlparse
    state = parse_qs(urlparse(start.headers["location"]).query)["state"][0]

    # Reject mismatched state (also consumes/clears the state cookie)
    bad = c.get("/api/auth/google/callback?code=abc&state=wrong", follow_redirects=False)
    assert bad.status_code == 302 and "/login/?error=" in bad.headers["location"]

    # Mock Google token + unverified email rejected with a fresh state cookie
    start_unv = c.get("/api/auth/google/start", follow_redirects=False)
    state_unv = parse_qs(urlparse(start_unv.headers["location"]).query)["state"][0]
    import api.auth as auth_mod
    monkeypatch.setattr(auth_mod, "_exchange_google_code", lambda code: "fake-access")
    monkeypatch.setattr(
        auth_mod,
        "_fetch_google_userinfo",
        lambda tok: {"email": "g@example.com", "email_verified": False, "name": "G User"},
    )
    unv = c.get(f"/api/auth/google/callback?code=abc&state={state_unv}", follow_redirects=False)
    assert unv.status_code == 302 and "not+verified" in unv.headers["location"]

    # Verified email creates account and session cookie
    start2 = c.get("/api/auth/google/start", follow_redirects=False)
    state2 = parse_qs(urlparse(start2.headers["location"]).query)["state"][0]
    monkeypatch.setattr(
        auth_mod,
        "_fetch_google_userinfo",
        lambda tok: {"email": "G@Example.com", "email_verified": True, "name": "G User"},
    )
    ok = c.get(f"/api/auth/google/callback?code=abc&state={state2}", follow_redirects=False)
    assert ok.status_code == 302 and ok.headers["location"] == "/dashboard/"
    me = c.get("/api/auth/me").json()["user"]
    assert me["email"] == "g@example.com" and me["is_verified"] is True
