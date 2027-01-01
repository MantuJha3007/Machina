# Lightweight design workspace

Local prototype for generative design of **flat, constant-thickness machine parts** (brackets,
links, plates) loaded in their own plane. Import a STEP part, fix faces, apply loads, and get a
lighter design that is checked by a second, separate solver and exported as STEP.

It is an engineering prototype. It is **not validated for production use**; no result has been
compared with a physical test. Read [docs/LIMITATIONS.md](docs/LIMITATIONS.md) first.

## What it does

1. STEP import (one solid, constant thickness), or three built-in sample parts
2. Material, fixed faces, loads, manufacturing limits, keep-solid / keep-empty regions
3. Analysis of the original part
4. SIMP topology optimization with a minimum-width control
5. Rebuild as a CAD solid, export STEP and STL
6. Independent 3D check: Netgen quadratic tetrahedra solved by CalculiX
7. Manufacturing checks, comparison with the original and with a thinner plate of equal mass
8. 3D web interface and PDF report
9. AI warm start: code only, never trained (see [ml/RESULTS.md](ml/RESULTS.md))

## Requirements

- Python 3.12, Node 20 or newer
- Docker (runs CalculiX), or a native `ccx` binary with `LWD_CCX` set to its path
- About 2 GB of disk for Python packages. No GPU.

Developed and tested on Windows 11 only.

## Install

From the repository folder, in PowerShell:

```powershell
python -m venv .venv
```

```powershell
.venv\Scripts\Activate.ps1
```

```powershell
pip install -r requirements.txt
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

Optional, only to experiment with the untrained AI code:

```powershell
pip install -r requirements-ai.txt --index-url https://download.pytorch.org/whl/cpu
```

## Run

Start Docker, then:

```powershell
python run_app.py
```

Open http://127.0.0.1:8000. Set `LWD_PORT` to use another port and `LWD_DATA` to move the data
folder (default `data/app`). The app has no login and listens on this computer only; do not expose
it to a network.

First run: choose **Wall bracket**, then **Optimize and verify**. It takes about two to three
minutes.

## Test and benchmark

```powershell
pip install -r requirements-dev.txt
```

```powershell
python -m pytest
```

Tests marked `ccx` need Docker; skip them with `-m "not ccx"`. The browser test uses the installed
Microsoft Edge or Chrome.

```powershell
python -m benchmarks.run
```

## Documentation

| File | Content |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Components and data flow |
| [docs/METHODOLOGY.md](docs/METHODOLOGY.md) | Engineering methods and assumptions |
| [docs/RESULTS.md](docs/RESULTS.md) | Test results, status of each feature, scorecard |
| [docs/LIMITATIONS.md](docs/LIMITATIONS.md) | Known bugs and limitations |
| [benchmarks/RESULTS.md](benchmarks/RESULTS.md) | Benchmark and solver comparison |
| [ml/RESULTS.md](ml/RESULTS.md) | AI experiment (not run) |
| [demo/DEMO_GUIDE.md](demo/DEMO_GUIDE.md) | Four demos and how to present them |
| [docs/LICENSES.md](docs/LICENSES.md) | Dependency licences |
