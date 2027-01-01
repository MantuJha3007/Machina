# Implementation plan

Scope stays 2.5D. Order: P0 (correctness of what exists), P1 (engineering trust), P2, P3. Generated together with the task breakdown and queue; edit all three consistently.

## Product areas

| Area | Status | Tasks |
| --- | --- | --- |
| 1 CAD/STEP upload and validation | implemented | T-04, T-07, T-10 |
| 2 Material selection | implemented (4 fixed materials, unconfirmed values) | none planned |
| 3 Loads, supports, boundary conditions | implemented; axes unclear | T-02, T-12 |
| 4 Meshing | implemented | T-08 |
| 5 Baseline FEA | implemented | T-03 |
| 6 SIMP | implemented | T-05, T-17 |
| 7 Filtering and projection | implemented | T-05 |
| 8 Visualization | implemented; broken for rotated parts | T-01 |
| 9 Reconstruction | partial (faceted) | T-06 |
| 10 Independent 3D verification | implemented | T-08 |
| 11 Stress, displacement, safety factor | implemented, linear static | T-08, T-17 |
| 12 Manufacturing checks | implemented raster checks | T-05 |
| 13 Original vs optimized | implemented | T-01 |
| 14 Reports and export | implemented | T-09, T-15 |
| 15 Frontend/backend integration | implemented | T-01, T-03, T-19 |
| 16 AI experiments | code only, not run | T-13 to T-16 |
| 17 End-to-end testing | implemented on Windows | T-11, T-18 |

## Milestones

- **M1 Correct**: T-01 to T-04
- **M2 Trustworthy**: T-05 to T-11
- **M3 AI decision**: T-13 to T-16 (only if the owner wants AI)
- **M4 Extend**: T-12, T-17 to T-19

## Tasks

### T-01 (P0) Correct 3D mesh views for any part orientation

- **Status:** broken (K-01)
- **Area:** 8 Visualization / 15 Integration
- **Existing files:** api/app.py::mesh, engine/verify.py::local_coords, web/src/Viewer.jsx
- **Create or modify:** api/app.py, tests/test_api.py
- **Knowledge:** coordinate frames, NumPy
- **Depends on:** none
- **Approach:**
  1. Write a failing API test: rotate the bracket about X, upload, run baseline, check mesh positions lie in the profile bounds and 0..thickness
  2. In api.app.mesh load the run's profile frame and return positions as (u, v, w) and displacements rotated into the same basis
  3. Check Compare view in a browser with the rotated part
- **Expected behaviour:** Mesh views match the setup view for any orientation
- **Acceptance:** positions within profile bounds (+/- 0.5 mm) and 0..thickness; displacement magnitudes unchanged; XY parts identical to before
- **Tests:** new API test; tests/test_api.py; tests/test_ui.py
- **Risks:** transforming exports by mistake: STEP/STL must stay in CAD coordinates
- **Done when:** acceptance met, full `pytest` passes, docs and status updated.

### T-02 (P0) Make force directions unambiguous

- **Status:** broken (K-02)
- **Area:** 3 Loads and supports
- **Existing files:** engine/geometry.py::extract_profile, web/src/App.jsx, web/src/Viewer.jsx, engine/report.py
- **Create or modify:** App.jsx, Viewer.jsx, report.py, tests
- **Knowledge:** frames, React, three.js
- **Depends on:** T-01
- **Approach:**
  1. Send the frame with the profile
  2. Show U and V axis arrows in the setup view and label inputs with the CAD direction they mean
  3. Print the same in the PDF
- **Expected behaviour:** User can tell which CAD direction each force component acts in
- **Acceptance:** for XY, XZ and YZ parts the label and arrow match the frame; the 3D load direction matches
- **Tests:** frame unit tests; browser test on a rotated part
- **Risks:** changing the force convention silently would alter saved setups; label, do not redefine
- **Done when:** acceptance met, full `pytest` passes, docs and status updated.

### T-03 (P0) Health check honours a native CalculiX

- **Status:** broken (K-04)
- **Area:** 5 Baseline FEA / 15
- **Existing files:** api/app.py::health, engine/verify.py::run_ccx
- **Create or modify:** both, tests/test_api.py
- **Knowledge:** FastAPI
- **Depends on:** none
- **Approach:**
  1. Add verify.solver_available() covering LWD_CCX and the Docker image
  2. Use it in health
  3. Test both branches with monkeypatch
- **Expected behaviour:** UI shows ready exactly when a solve can run
- **Acceptance:** true with a valid LWD_CCX and no Docker; false with neither
- **Tests:** new API tests
- **Risks:** native path never exercised so far: run one real native solve if possible
- **Done when:** acceptance met, full `pytest` passes, docs and status updated.

### T-04 (P0) Portable data folder and migrations

- **Status:** broken (K-03, K-14)
- **Area:** 1 Upload / database
- **Existing files:** api/store.py, api/app.py, worker/main.py
- **Create or modify:** store.py, app.py, worker/main.py, tests
- **Knowledge:** SQLite
- **Depends on:** none
- **Approach:**
  1. Add PRAGMA user_version migration step
  2. Store paths relative to the data folder; resolve on read
  3. Migrate absolute paths whose file name exists under data_dir()/geometry
  4. Test with a moved folder
- **Expected behaviour:** Data folder can be moved
- **Acceptance:** old database upgrades; runs work after the move; no data lost
- **Tests:** migration test from a saved old schema
- **Risks:** back up app.db before migrating
- **Done when:** acceptance met, full `pytest` passes, docs and status updated.

### T-05 (P1) Cantilever meets minimum wall width

- **Status:** broken (K-05)
- **Area:** 6 SIMP / 7 Filtering / 12 Manufacturing
- **Existing files:** engine/topopt.py, engine/pipeline.py::filter_radius, engine/manufacturing.py, engine/rebuild.py
- **Create or modify:** as found necessary
- **Knowledge:** robust topology optimization, morphology
- **Depends on:** none
- **Approach:**
  1. Map where the 18 flagged regions are (save the raster difference)
  2. Classify: real thin members, tips at tangencies, or check over-sensitivity
  3. Test candidate fixes: filter radius above wall, eta values, geometric-constraint continuation
  4. Re-run all benchmarks
- **Expected behaviour:** Cantilever passes honestly, or the reason is documented
- **Acceptance:** 0 flagged regions with the same 4 mm limit; bracket and link still pass; compliance change reported
- **Tests:** test_manufacturing.py, test_topopt.py, benchmarks
- **Risks:** tuning the checker to hide real thin walls is not allowed
- **Done when:** acceptance met, full `pytest` passes, docs and status updated.

### T-06 (P1) Smooth lines and arcs in rebuilt CAD

- **Status:** partial (K-06)
- **Area:** 9 Reconstruction
- **Existing files:** engine/rebuild.py
- **Create or modify:** rebuild.py, tests/test_geometry.py
- **Knowledge:** OCCT curves, curve fitting
- **Depends on:** T-05
- **Approach:**
  1. Fit lines and arcs or splines to each contour with a deviation bound
  2. Keep a polygon fallback when the solid is invalid
  3. Check wall, volume and FEA gap again
- **Expected behaviour:** Fewer faces, smooth walls
- **Acceptance:** valid single solid; deviation <= 0.25 element; face count much lower; all checks still run on the exported solid
- **Tests:** geometry tests incl. STEP round trip; benchmarks
- **Risks:** self-intersecting fits
- **Done when:** acceptance met, full `pytest` passes, docs and status updated.

### T-07 (P1) Stronger STEP validation and interoperability

- **Status:** partial
- **Area:** 1 Upload and validation
- **Existing files:** engine/geometry.py
- **Create or modify:** geometry.py, tests
- **Knowledge:** STEP, OCCT
- **Depends on:** none
- **Approach:**
  1. Add fixtures: inch units, chamfer, pocket, multi-solid, assembly
  2. Give a specific message for each rejection
  3. Manually open exports in a second CAD system and record it
- **Expected behaviour:** Clear accept or reject
- **Acceptance:** fixtures behave as documented; interoperability recorded
- **Tests:** test_geometry.py
- **Risks:** only use CAD files you created or may share
- **Done when:** acceptance met, full `pytest` passes, docs and status updated.

### T-08 (P1) Mesh convergence study and equilibrium gate

- **Status:** partial (K-10)
- **Area:** 4 Meshing / 10-11 Verification
- **Existing files:** engine/pipeline.py, engine/verify.py, engine/report.py
- **Create or modify:** same, tests
- **Knowledge:** FEM convergence
- **Depends on:** none
- **Approach:**
  1. Add a third mesh level for displacement and compliance
  2. Fail the run if reaction_error > 1e-3 (confirm threshold on benchmarks)
  3. Report peak stress trend
- **Expected behaviour:** Evidence of convergence in the report
- **Acceptance:** three levels reported; gate tested
- **Tests:** test_verify.py
- **Risks:** longer run time
- **Done when:** acceptance met, full `pytest` passes, docs and status updated.

### T-09 (P1) Delete projects and runs

- **Status:** missing (K-07)
- **Area:** 14 Reports / 15 / privacy
- **Existing files:** api/app.py, api/store.py, web/src/App.jsx
- **Create or modify:** same, tests
- **Knowledge:** SQL, FastAPI, React
- **Depends on:** T-04
- **Approach:**
  1. DELETE endpoints removing rows and files
  2. Confirm dialog in UI
  3. Refuse while running
- **Expected behaviour:** User can remove CAD and results
- **Acceptance:** files and rows gone; other projects untouched
- **Tests:** API tests
- **Risks:** irreversible: confirm first, never delete outside data_dir()
- **Done when:** acceptance met, full `pytest` passes, docs and status updated.

### T-10 (P1) Isolate STEP parsing

- **Status:** missing (K-08)
- **Area:** 1 Upload / security
- **Existing files:** api/app.py, engine/geometry.py
- **Create or modify:** same, tests
- **Knowledge:** multiprocessing
- **Depends on:** none
- **Approach:**
  1. Parse in a subprocess with timeout
  2. Return 422 on timeout or crash
- **Expected behaviour:** A hostile file cannot hang the API
- **Acceptance:** a forced slow parse times out; API stays responsive
- **Tests:** API test
- **Risks:** Windows process start cost
- **Done when:** acceptance met, full `pytest` passes, docs and status updated.

### T-11 (P1) External engineering validation

- **Status:** missing
- **Area:** 17 Testing / validation
- **Existing files:** docs/VALIDATION_AND_BENCHMARKS.md, benchmarks/
- **Create or modify:** new reference cases
- **Knowledge:** FEA, experiment design
- **Depends on:** owner: access to reference software or a test rig
- **Approach:**
  1. Choose reference cases
  2. Compare with a trusted third solver or physical measurement
  3. Record method, tolerance, result
- **Expected behaviour:** Independent evidence exists
- **Acceptance:** stated tolerance met or discrepancy explained
- **Tests:** recorded evidence
- **Risks:** never present solver agreement as physical validation
- **Done when:** acceptance met, full `pytest` passes, docs and status updated.

### T-12 (P2) Multiple load cases (2D)

- **Status:** missing; needs owner approval
- **Area:** 3 Loads / 6 SIMP
- **Existing files:** engine/fea.py, topopt.py, verify.py, pipeline.py, api, web
- **Create or modify:** same
- **Knowledge:** weighted compliance
- **Depends on:** owner decision
- **Approach:**
  1. Extend setup schema
  2. Sum weighted compliance and sensitivities
  3. Verify each case separately
- **Expected behaviour:** One design checked under several loads
- **Acceptance:** finite-difference test; every case verified
- **Tests:** new tests
- **Risks:** schema change needs migration
- **Done when:** acceptance met, full `pytest` passes, docs and status updated.

### T-13 (P2) Robust dataset generation

- **Status:** partial (K-09)
- **Area:** 16 AI
- **Existing files:** ml/generate.py, ml/common.py
- **Create or modify:** same, tests/test_ml.py
- **Knowledge:** multiprocessing, data QA
- **Depends on:** none
- **Approach:**
  1. Write shards as results arrive and resume
  2. Quality filters and duplicate hashes
  3. Dataset version file
- **Expected behaviour:** A stopped job loses at most one shard
- **Acceptance:** resume test; manifest has commit and SHA-256
- **Tests:** tests/test_ml.py
- **Risks:** disk use
- **Done when:** acceptance met, full `pytest` passes, docs and status updated.

### T-14 (P2) Complete the evaluation

- **Status:** partial
- **Area:** 16 AI
- **Existing files:** ml/evaluate.py, ml/RESULTS.md
- **Create or modify:** evaluate.py, tests/test_ml.py
- **Knowledge:** statistics, CalculiX
- **Depends on:** T-13
- **Approach:**
  1. Add inference time, CalculiX metrics, manufacturing checks, fallback rate
  2. Bootstrap intervals and criteria A1-A7
  3. Write to a versioned folder, not over RESULTS.md
- **Expected behaviour:** Evaluation can support a decision
- **Acceptance:** all metrics of AI_EVALUATION_FRAMEWORK.md produced on a tiny smoke set
- **Tests:** tests/test_ml.py
- **Risks:** run time with CalculiX
- **Done when:** acceptance met, full `pytest` passes, docs and status updated.

### T-15 (P2) Model versioning and disclosure

- **Status:** missing
- **Area:** 16 AI / 14 Reports
- **Existing files:** ml/train.py, ml/warmstart.py, worker/main.py, engine/report.py
- **Create or modify:** same
- **Knowledge:** PyTorch
- **Depends on:** none
- **Approach:**
  1. Store metadata in the checkpoint
  2. Record version in result.json and PDF
- **Expected behaviour:** Every AI-started result is traceable
- **Acceptance:** result and PDF show model version or 'no AI'
- **Tests:** tests
- **Risks:** old checkpoints without metadata: reject
- **Done when:** acceptance met, full `pytest` passes, docs and status updated.

### T-16 (P3) Run the warm-start experiment

- **Status:** not run; needs owner approval
- **Area:** 16 AI
- **Existing files:** ml/
- **Create or modify:** model outside git, docs/AI_*
- **Knowledge:** ML evaluation
- **Depends on:** T-13, T-14, T-15, owner approval
- **Approach:**
  1. Agree dataset size with owner
  2. Generate, train, evaluate
  3. Report and decide
- **Expected behaviour:** ACCEPT, REJECT or NEEDS MORE TESTING with evidence
- **Acceptance:** criteria in AI_ACCEPTANCE_CRITERIA.md applied
- **Tests:** regression suite
- **Risks:** compute time; honest negative result is acceptable
- **Done when:** acceptance met, full `pytest` passes, docs and status updated.

### T-17 (P3) Displacement and stress constraints in the optimizer

- **Status:** missing; decision open
- **Area:** 6 SIMP / 11 Limits
- **Existing files:** engine/topopt.py
- **Create or modify:** new optimizer path in topopt.py, not a parallel module
- **Knowledge:** MMA, adjoints
- **Depends on:** owner decision, T-08
- **Approach:**
  1. Choose a permissively licensed or own MMA
  2. Displacement adjoint first, then aggregated stress
  3. Validate sensitivities by finite difference
- **Expected behaviour:** Limits drive the design
- **Acceptance:** constraints met on benchmarks; gradients match finite differences
- **Tests:** test_topopt.py
- **Risks:** convergence difficulty; keep compliance mode
- **Done when:** acceptance met, full `pytest` passes, docs and status updated.

### T-18 (P2) CI and clean-machine support

- **Status:** partial
- **Area:** 17 Testing
- **Existing files:** .github/workflows (new), requirements
- **Create or modify:** CI file
- **Knowledge:** GitHub Actions, Docker
- **Depends on:** owner approval to use CI minutes
- **Approach:**
  1. Linux job: install, build, pytest
  2. Record platform results
- **Expected behaviour:** Each change is tested automatically
- **Acceptance:** green run on a clean runner
- **Tests:** full suite
- **Risks:** Linux is untested; expect path issues
- **Done when:** acceptance met, full `pytest` passes, docs and status updated.

### T-19 (P3) Interface polish

- **Status:** partial (K-11, K-13)
- **Area:** 15 Frontend
- **Existing files:** web/src, api/app.py
- **Create or modify:** same
- **Knowledge:** React
- **Depends on:** T-01
- **Approach:**
  1. Readable region errors
  2. Keep trial label during search
  3. Rectangle keep regions and region preview
  4. Split the bundle
- **Expected behaviour:** Clearer interface
- **Acceptance:** issues closed; browser test passes
- **Tests:** test_ui.py
- **Risks:** scope creep
- **Done when:** acceptance met, full `pytest` passes, docs and status updated.
