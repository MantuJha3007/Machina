# Known issues

Severity: High = wrong or misleading result or blocks use; Medium; Low.

| ID | Sev | Issue | Evidence | Task |
| --- | --- | --- | --- | --- |
| K-01 | High | 3D mesh and Compare views are wrong for parts not drawn in the XY plane: the API returns global CAD coordinates, the viewer assumes the part's local (u,v,w) frame. Numbers and exports are unaffected | probe: bracket rotated 90 deg about X has profile v in [-100,0] but mesh y in [-6,0], z in [0,100] | T-01 |
| K-02 | High | Load Fx, Fy are in the part's local (U,V) frame, not CAD axes, and the UI does not say so. For the rotated bracket V = global -Z | same probe, `geometry.extract_profile` | T-02 |
| K-03 | Medium | `geometries.path` is absolute; moving the folder breaks new runs and the live grid for old geometries | the copied database still points at the old folder | T-04 |
| K-04 | Medium | With `LWD_CCX` (native solver) the UI says CalculiX is unavailable | `api/app.py::health` only checks Docker | T-03 |
| K-05 | Medium | Cantilever sample fails minimum wall width (18 regions, limit 4 mm) | `benchmarks/RESULTS.md` | T-05 |
| K-06 | Medium | New cut walls in STEP are short flat facets | `engine/rebuild.py` | T-06 |
| K-07 | Medium | No delete or retention for uploaded CAD and results | `api/app.py` | T-09 |
| K-08 | Medium | STEP parsing runs in the API process with no time or memory limit | `api/app.py::upload_geometry` | T-10 |
| K-09 | Medium | AI: data generator saves only at the end; evaluation lacks wall-clock gate, 3D checks and intervals; no model versioning; PDF omits AI use | `ml/`, `engine/report.py` | T-13 to T-15 |
| K-10 | Low | Equilibrium error is recorded but is not a pass/fail check | `engine/pipeline.py` | T-08 |
| K-11 | Low | Terse error for a malformed keep region (`'r'`) | probe: 422 `{"detail":"'r'"}` | T-19 |
| K-12 | Low | Cancel waits for the current CalculiX solve | `worker/main.py` | - |
| K-13 | Low | Trial number disappears from the status line during search iterations | `App.jsx`, `pipeline.run_search` (read from code, not observed) | T-19 |
| K-14 | Low | No database migrations | `api/store.py` | T-04 |

Engineering limits that are by design: [docs/ENGINEERING_LIMITATIONS.md](docs/ENGINEERING_LIMITATIONS.md).

## Risks
Results could be mistaken for certification; no external validation; single platform tested
(Windows 11); LGPL components need review before distribution; no user or market testing.

## Unresolved decisions
See [docs/DECISIONS.md](docs/DECISIONS.md#open-decisions-owners-call).
