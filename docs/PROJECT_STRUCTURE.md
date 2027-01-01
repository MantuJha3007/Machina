# Project structure

The repository root is the folder that holds `run_app.py` and `.git`. Open that folder in your
editor or agent (on the author's machine: `D:\Download\lightweight-design\lwd`).

| Path | Contents |
| --- | --- |
| `engine/profile.py` | `Edge`, `PartProfile`: 2D outline in a local (u, v) frame |
| `engine/geometry.py` | STEP load and checks, `find_prism`, `extract_profile`, STEP/STL write |
| `engine/fea.py` | `Grid`, `Model`: Q4 plane stress, boundary conditions, solve |
| `engine/topopt.py` | `Simp`, filter, projection, OC update, `COLD_SCHEDULE`, `SHORT_SCHEDULE` |
| `engine/rebuild.py` | density contour -> extruded prism -> boolean with original solid |
| `engine/verify.py` | Netgen tet10 mesh, CalculiX deck, parser, `analyse` |
| `engine/manufacturing.py` | raster checks: wall, slot, inside radius, connectivity |
| `engine/pipeline.py` | `validate_setup`, `keep_regions`, `filter_radius`, `run`, `run_search` |
| `engine/materials.py` | material table |
| `engine/benchmarks.py` | sample parts and their default setups |
| `engine/report.py` | PDF report |
| `api/app.py`, `api/store.py` | HTTP API, SQLite |
| `worker/main.py` | job loop |
| `web/src/App.jsx` | state, forms, polling |
| `web/src/Viewer.jsx` | three.js scene: setup, density/field cubes, result meshes |
| `web/src/Results.jsx` | convergence chart, comparison table, checks list |
| `web/src/api.js`, `colors.js`, `styles.css` | API client, colour ramps, styles |
| `web/test/integration.mjs` | drives `api.js` against a running server (run by pytest) |
| `ml/` | warm-start experiment code: `problems`, `common`, `generate`, `model`, `train`, `warmstart`, `evaluate`. No trained model exists |
| `tests/` | pytest suite, see [TESTING_STRATEGY.md](TESTING_STRATEGY.md) |
| `benchmarks/run.py`, `benchmarks/RESULTS.md` | benchmark runner and its generated output |
| `demo/` | `make_demos.py`, four figures, input STEP files, presentation guide; `demo/output/` is ignored |
| `infra/ccx.Dockerfile` | CalculiX image |
| `scripts/licenses.py` | regenerates [DEPENDENCY_LICENSES.md](DEPENDENCY_LICENSES.md) |
| `.agents/skills/`, `AGENTS.md`, `GEMINI.md` | instructions for coding agents |
| `data/` | local run data (ignored by git) |
