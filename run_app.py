"""Start the API (with the built web interface) and the worker.   python run_app.py"""
import os
import subprocess
import sys

import uvicorn

if __name__ == "__main__":
    port = int(os.environ.get("LWD_PORT", "8000"))
    worker = subprocess.Popen([sys.executable, "-m", "worker.main"], cwd=os.path.dirname(os.path.abspath(__file__)))
    try:
        uvicorn.run("api.app:app", host="127.0.0.1", port=port, log_level="warning")
    finally:
        worker.terminate()
