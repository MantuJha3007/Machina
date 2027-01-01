import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


@pytest.fixture
def live_server(tmp_path):
    """The real application (API, built interface and worker) on a free local port."""
    import os
    import socket
    import subprocess
    import sys
    import time
    import urllib.request
    from pathlib import Path

    root = Path(__file__).resolve().parents[1]
    if not ((root / "web" / "out").is_dir() or (root / "web" / "dist").is_dir()):
        pytest.skip("build the interface first: npm run build --prefix web")
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    env = {
        **os.environ,
        "LWD_PORT": str(port),
        "LWD_DATA": str(tmp_path / "data"),
        "LWD_MAIL_MODE": "console",
    }
    server = subprocess.Popen([sys.executable, "run_app.py"], cwd=root, env=env)
    url = f"http://127.0.0.1:{port}"
    try:
        for _ in range(100):
            try:
                urllib.request.urlopen(url + "/api/health", timeout=20)
                break
            except OSError:
                time.sleep(0.3)
        yield url
    finally:
        # run_app starts the worker as a child; stop the whole tree.
        if os.name == "nt":
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(server.pid)], capture_output=True)
        else:
            server.terminate()
        server.wait(timeout=20)


def seed_verified_user(data_dir: Path, email: str = "tester@example.com",
                       password: str = "password123", name: str = "Tester") -> None:
    """Insert a verified user directly into the test SQLite database."""
    import sqlite3
    import time

    from api import auth

    db_path = Path(data_dir) / "app.db"
    with sqlite3.connect(db_path, timeout=30) as con:
        con.execute(
            "INSERT OR REPLACE INTO users(email, name, password_hash, is_verified, created) "
            "VALUES(?, ?, ?, 1, ?)",
            (email.strip().lower(), name, auth._hash_password(password), time.time()),
        )
        con.commit()


@pytest.fixture
def test_user(live_server, tmp_path):
    """Create a verified account in live_server's isolated database and return credentials."""
    creds = {"email": "tester@example.com", "password": "password123", "name": "Tester"}
    seed_verified_user(tmp_path / "data", **creds)
    return creds
