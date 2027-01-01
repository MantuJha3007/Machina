"""Start the API (with the built web interface) and the worker.   python run_app.py"""
import os
import subprocess
import sys

from pathlib import Path

import uvicorn


def _load_dotenv(path: Path) -> None:
    """Load simple KEY=VALUE lines from .env without overriding existing environment variables."""
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key, value = key.strip(), value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
            value = value[1:-1]
        if key:
            os.environ.setdefault(key, value)


if __name__ == "__main__":
    root = Path(__file__).resolve().parent
    _load_dotenv(root / ".env")
    port = int(os.environ.get("LWD_PORT", "8000"))
    worker = subprocess.Popen([sys.executable, "-m", "worker.main"], cwd=str(root))
    try:
        uvicorn.run("api.app:app", host="127.0.0.1", port=port, log_level="warning")
    finally:
        worker.terminate()
