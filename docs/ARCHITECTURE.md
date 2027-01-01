# Architecture

## Components

```
Browser: React 19 + three.js (web/src)
   | HTTP/JSON on 127.0.0.1, UI polls GET /api/runs/{id} every 0.8 s
FastAPI (api/app.py) ------ SQLite data/app/app.db (api/store.py)
   |  inserts runs with status 'queued'          ^ claim, status, progress, cancel flag
   |  serves web/dist                            |
Worker (worker/main.py): one process, one job ---+
   |
engine/ (no web imports) --> data/app/runs/<id>/ : result.json, fields_*.npz, mesh_*.npz,
   |                                               live_density.npy, optimized.step/.stl, report.pdf
   +--> CalculiX: `docker run --rm -i --network none lwd-ccx`, deck on stdin, results on stdout
        (or a native binary named by LWD_CCX)
```

`run_app.py` starts the worker as a child process, then Uvicorn.

## Data flow of one optimization run

1. UI creates a project, then a geometry (sample part or STEP upload). The API stores the STEP
   file in `data/app/geometry/<uuid>.step` and the extracted 2D profile as JSON.
2. `PUT .../setup` validates by actually building the grid, model, keep regions and filter.
3. `POST .../runs` queues a run. The worker claims it and reloads the STEP file.
4. `engine.pipeline.run`: baseline 2D and 3D -> optimize -> rebuild -> verify (coarse, fine,
   thinner plate) -> manufacturing checks -> `result.json`. Then `engine.report.write_report`.
5. UI fetches fields, meshes and exports.

## Boundaries that must be kept

- `engine/` never imports `api/`, `worker/` or `web/`. Engineering numbers are computed only there.
- The UI displays numbers; it does not derive engineering results. It does compute display values
  (colour scales, deformed shape at a chosen exaggeration).
- `engine/verify.py` must not use `engine/fea.py` or `engine/topopt.py` (a test enforces this).
- `ml/` is optional. Only `worker/main.py` imports it, lazily, for mode `optimize_ai`.

## Concurrency and failure handling

- One job at a time. Claiming uses `BEGIN IMMEDIATE`.
- Cancel is cooperative: checked in the progress callback (stages and optimizer iterations), not
  inside a CalculiX call.
- On worker start, runs left `running` are marked `failed`.
- `ModelError`, `GeometryError`, `VerificationError` and `ValueError` become a readable run error.

Rationale and rejected alternatives: [DECISIONS.md](DECISIONS.md).
