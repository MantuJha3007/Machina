# Lightweight design workspace

Local prototype for topology optimization of **flat, constant-thickness machine parts** (brackets,
links, plates) loaded in their own plane. Import STEP, fix faces, apply loads, get a lighter
design that a second, separate solver (CalculiX) checks, and export it as STEP.

**Prototype. Not validated for production use; no physical test has been done.**

**Coding agents:** read [AGENTS.md](AGENTS.md) first, then [HANDOVER.md](HANDOVER.md).

## Features
STEP import/export; four materials; supports, loads, keep regions; 2D FEM baseline; SIMP with
minimum-width control and live view; CAD rebuild; 3D verification; manufacturing checks; comparison
with the original and an equal-mass thinner plate; lightest-design search; PDF report; 3D web UI.
An AI warm start exists as **code only, never trained**.

## Architecture in one line
React UI -> FastAPI + SQLite -> one worker -> `engine/` -> CalculiX in Docker. See
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Quick start (Windows PowerShell, from this folder)
Needs Python 3.12, Node 20.19+, Docker Desktop running. Details:
[docs/ENVIRONMENT_SETUP.md](docs/ENVIRONMENT_SETUP.md).

```powershell
python -m venv .venv
```
```powershell
.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```
```powershell
npm ci --prefix web
```
```powershell
npm run build --prefix web
```
```powershell
docker build -t lwd-ccx -f infra/ccx.Dockerfile infra
```
```powershell
.venv\Scripts\python.exe run_app.py
```
Open http://127.0.0.1:8000, click **Wall bracket**, then **Optimize and verify** (2-3 minutes).

```powershell
.venv\Scripts\python.exe -m pytest
```

## Documentation
Index: [docs/README.md](docs/README.md). Start with [PROJECT_STATUS.md](PROJECT_STATUS.md),
[KNOWN_ISSUES.md](KNOWN_ISSUES.md) and [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md).
