"""Runs the interface's own API client in Node against the real server and worker."""
import os
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
pytestmark = pytest.mark.ccx


@pytest.mark.skipif(not shutil.which("node"), reason="needs Node")
def test_interface_client_against_real_server(live_server, test_user):
    r = subprocess.run(
        ["node", "test/integration.mjs"],
        cwd=ROOT / "web",
        env={
            **os.environ,
            "LWD_URL": live_server,
            "LWD_TEST_EMAIL": test_user["email"],
            "LWD_TEST_PASSWORD": test_user["password"],
        },
        capture_output=True,
        text=True,
        timeout=420,
    )
    assert r.returncode == 0, r.stdout + r.stderr
