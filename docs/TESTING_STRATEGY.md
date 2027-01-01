# Testing strategy

Run all: `python -m pytest`. Without Docker: `python -m pytest -m "not ccx"`. One file:
`python -m pytest tests/test_fea.py -q`. Coverage (not yet measured):
`python -m pytest --cov=engine --cov=api --cov=worker`.

| Level | File | Covers |
| --- | --- | --- |
| Unit / numerical | `test_fea.py` | element modes, patch test, equilibrium, Timoshenko, mesh refinement, scikit-fem, bad BCs |
| Unit / numerical | `test_topopt.py` | finite-difference gradients, filter, volume, convergence, reproducibility, MBB reference |
| Geometry | `test_geometry.py` | STEP round trip, frames, rejections, rebuild |
| Checks | `test_manufacturing.py` | wall, slot, corner, disconnection |
| Engineering | `test_verify.py` | exact bar, 2D vs CalculiX, independence, full pipeline |
| Failure / search | `test_failures.py` | missing solver, bad load, cancel, failed limit, lightest-design search |
| API | `test_api.py` | validation, upload, cancel, full run |
| Integration | `test_frontend_integration.py` | `web/src/api.js` against the real server |
| End to end | `test_ui.py` | browser: upload, cancel, run, views, downloads, reload, narrow window |

Handover state: 57 passed (clean clone, 2027-01-01). Without Docker: 47 pass, 10 deselected, 73 % line coverage of engine, api and worker (subprocesses not counted). Full-suite coverage is not measured.

Gaps: no `ml/` tests; no rotated-part test through the API or UI (K-01 slipped through); PDF content
not asserted; Linux/macOS; load and security testing; external engineering validation.

Rules: never loosen a tolerance to pass; every bug fix gets a test; regression = full suite plus
`python -m benchmarks.run` compared with [VALIDATION_AND_BENCHMARKS.md](VALIDATION_AND_BENCHMARKS.md).
