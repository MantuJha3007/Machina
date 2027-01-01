# Agent task queue

Take the first `todo` whose dependencies are done. States: todo, in progress, blocked, done.
**Next: T-01.**

| Order | Task | Priority | Name | Depends on | State |
| --- | --- | --- | --- | --- | --- |
| 1 | T-01 | P0 | Correct 3D mesh views for any part orientation | none | todo |
| 2 | T-02 | P0 | Make force directions unambiguous | T-01 | todo |
| 3 | T-03 | P0 | Health check honours a native CalculiX | none | todo |
| 4 | T-04 | P0 | Portable data folder and migrations | none | todo |
| 5 | T-05 | P1 | Cantilever meets minimum wall width | none | todo |
| 6 | T-06 | P1 | Smooth lines and arcs in rebuilt CAD | T-05 | todo |
| 7 | T-07 | P1 | Stronger STEP validation and interoperability | none | todo |
| 8 | T-08 | P1 | Mesh convergence study and equilibrium gate | none | todo |
| 9 | T-09 | P1 | Delete projects and runs | T-04 | todo |
| 10 | T-10 | P1 | Isolate STEP parsing | none | todo |
| 11 | T-11 | P1 | External engineering validation | owner: access to reference software or a test rig | blocked (owner) |
| 12 | T-12 | P2 | Multiple load cases (2D) | owner decision | blocked (owner) |
| 13 | T-13 | P2 | Robust dataset generation | none | todo |
| 14 | T-14 | P2 | Complete the evaluation | T-13 | todo |
| 15 | T-15 | P2 | Model versioning and disclosure | none | todo |
| 16 | T-18 | P2 | CI and clean-machine support | owner approval to use CI minutes | blocked (owner) |
| 17 | T-16 | P3 | Run the warm-start experiment | T-13, T-14, T-15, owner approval | blocked (owner) |
| 18 | T-17 | P3 | Displacement and stress constraints in the optimizer | owner decision, T-08 | blocked (owner) |
| 19 | T-19 | P3 | Interface polish | T-01 | todo |
