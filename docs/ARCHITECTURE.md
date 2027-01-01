# Architecture

```
Browser (React + Three.js)
   |  HTTP, polling every 0.8 s
API (FastAPI)  ---- SQLite: projects, geometries, setups, runs
   |                        ^
   | queued run             | status, progress, cancel flag
Worker (one process) -------+
   |
engine/ (no web code)  ---> data/app/runs/<id>/  result.json, fields, meshes, STEP, STL, PDF
   |
CalculiX (separate program, in Docker, deck sent on stdin, no network, no mounted folders)
```

| Path | Role |
| --- | --- |
| `engine/profile.py` | 2D outline of a part; each edge is one side face |
| `engine/geometry.py` | STEP import, prismatic-part detection, STEP/STL export |
| `engine/fea.py` | Q4 plane-stress finite elements on a square grid |
| `engine/topopt.py` | SIMP, density filter, projection, optimality-criteria update |
| `engine/rebuild.py` | Density field to CAD solid |
| `engine/verify.py` | Netgen mesh, CalculiX deck, result parsing |
| `engine/manufacturing.py` | Wall, slot, corner-radius and connectivity checks |
| `engine/pipeline.py` | One job from setup to verified result; lightest-design search |
| `engine/report.py` | PDF report |
| `api/`, `worker/`, `run_app.py` | Service layer |
| `web/` | Interface |
| `ml/` | Warm-start experiment; optional at run time |
| `benchmarks/`, `tests/` | Evidence |

The engine is usable without the web application (see `benchmarks/run.py`). One worker runs one
job at a time. Cancel is cooperative: it is checked between pipeline stages and optimizer
iterations, not in the middle of a CalculiX solve. A run interrupted by a worker restart is marked
failed.

Security: local single user, no authentication, bound to 127.0.0.1, host header checked, uploads
limited to 20 MB and parsed by Open CASCADE. Do not deploy it as a network service.
