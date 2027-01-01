# Detailed task breakdown

One box per reviewable change. Context and risks: [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

## T-01 Correct 3D mesh views for any part orientation (depends: none)
- [ ] T-01.1 Write a failing API test: rotate the bracket about X, upload, run baseline, check mesh positions lie in the profile bounds and 0..thickness
- [ ] T-01.2 In api.app.mesh load the run's profile frame and return positions as (u, v, w) and displacements rotated into the same basis
- [ ] T-01.3 Check Compare view in a browser with the rotated part
- [ ] T-01 accept: positions within profile bounds (+/- 0.5 mm) and 0..thickness; displacement magnitudes unchanged; XY parts identical to before

## T-02 Make force directions unambiguous (depends: T-01)
- [ ] T-02.1 Send the frame with the profile
- [ ] T-02.2 Show U and V axis arrows in the setup view and label inputs with the CAD direction they mean
- [ ] T-02.3 Print the same in the PDF
- [ ] T-02 accept: for XY, XZ and YZ parts the label and arrow match the frame; the 3D load direction matches

## T-03 Health check honours a native CalculiX (depends: none)
- [ ] T-03.1 Add verify.solver_available() covering LWD_CCX and the Docker image
- [ ] T-03.2 Use it in health
- [ ] T-03.3 Test both branches with monkeypatch
- [ ] T-03 accept: true with a valid LWD_CCX and no Docker; false with neither

## T-04 Portable data folder and migrations (depends: none)
- [ ] T-04.1 Add PRAGMA user_version migration step
- [ ] T-04.2 Store paths relative to the data folder; resolve on read
- [ ] T-04.3 Migrate absolute paths whose file name exists under data_dir()/geometry
- [ ] T-04.4 Test with a moved folder
- [ ] T-04 accept: old database upgrades; runs work after the move; no data lost

## T-05 Cantilever meets minimum wall width (depends: none)
- [ ] T-05.1 Map where the 18 flagged regions are (save the raster difference)
- [ ] T-05.2 Classify: real thin members, tips at tangencies, or check over-sensitivity
- [ ] T-05.3 Test candidate fixes: filter radius above wall, eta values, geometric-constraint continuation
- [ ] T-05.4 Re-run all benchmarks
- [ ] T-05 accept: 0 flagged regions with the same 4 mm limit; bracket and link still pass; compliance change reported

## T-06 Smooth lines and arcs in rebuilt CAD (depends: T-05)
- [ ] T-06.1 Fit lines and arcs or splines to each contour with a deviation bound
- [ ] T-06.2 Keep a polygon fallback when the solid is invalid
- [ ] T-06.3 Check wall, volume and FEA gap again
- [ ] T-06 accept: valid single solid; deviation <= 0.25 element; face count much lower; all checks still run on the exported solid

## T-07 Stronger STEP validation and interoperability (depends: none)
- [ ] T-07.1 Add fixtures: inch units, chamfer, pocket, multi-solid, assembly
- [ ] T-07.2 Give a specific message for each rejection
- [ ] T-07.3 Manually open exports in a second CAD system and record it
- [ ] T-07 accept: fixtures behave as documented; interoperability recorded

## T-08 Mesh convergence study and equilibrium gate (depends: none)
- [ ] T-08.1 Add a third mesh level for displacement and compliance
- [ ] T-08.2 Fail the run if reaction_error > 1e-3 (confirm threshold on benchmarks)
- [ ] T-08.3 Report peak stress trend
- [ ] T-08 accept: three levels reported; gate tested

## T-09 Delete projects and runs (depends: T-04)
- [ ] T-09.1 DELETE endpoints removing rows and files
- [ ] T-09.2 Confirm dialog in UI
- [ ] T-09.3 Refuse while running
- [ ] T-09 accept: files and rows gone; other projects untouched

## T-10 Isolate STEP parsing (depends: none)
- [ ] T-10.1 Parse in a subprocess with timeout
- [ ] T-10.2 Return 422 on timeout or crash
- [ ] T-10 accept: a forced slow parse times out; API stays responsive

## T-11 External engineering validation (depends: owner: access to reference software or a test rig)
- [ ] T-11.1 Choose reference cases
- [ ] T-11.2 Compare with a trusted third solver or physical measurement
- [ ] T-11.3 Record method, tolerance, result
- [ ] T-11 accept: stated tolerance met or discrepancy explained

## T-12 Multiple load cases (2D) (depends: owner decision)
- [ ] T-12.1 Extend setup schema
- [ ] T-12.2 Sum weighted compliance and sensitivities
- [ ] T-12.3 Verify each case separately
- [ ] T-12 accept: finite-difference test; every case verified

## T-13 Robust dataset generation (depends: none)
- [ ] T-13.1 Write shards as results arrive and resume
- [ ] T-13.2 Quality filters and duplicate hashes
- [ ] T-13.3 Dataset version file
- [ ] T-13 accept: resume test; manifest has commit and SHA-256

## T-14 Complete the evaluation (depends: T-13)
- [ ] T-14.1 Add inference time, CalculiX metrics, manufacturing checks, fallback rate
- [ ] T-14.2 Bootstrap intervals and criteria A1-A7
- [ ] T-14.3 Write to a versioned folder, not over RESULTS.md
- [ ] T-14 accept: all metrics of AI_EVALUATION_FRAMEWORK.md produced on a tiny smoke set

## T-15 Model versioning and disclosure (depends: none)
- [ ] T-15.1 Store metadata in the checkpoint
- [ ] T-15.2 Record version in result.json and PDF
- [ ] T-15 accept: result and PDF show model version or 'no AI'

## T-16 Run the warm-start experiment (depends: T-13, T-14, T-15, owner approval)
- [ ] T-16.1 Agree dataset size with owner
- [ ] T-16.2 Generate, train, evaluate
- [ ] T-16.3 Report and decide
- [ ] T-16 accept: criteria in AI_ACCEPTANCE_CRITERIA.md applied

## T-17 Displacement and stress constraints in the optimizer (depends: owner decision, T-08)
- [ ] T-17.1 Choose a permissively licensed or own MMA
- [ ] T-17.2 Displacement adjoint first, then aggregated stress
- [ ] T-17.3 Validate sensitivities by finite difference
- [ ] T-17 accept: constraints met on benchmarks; gradients match finite differences

## T-18 CI and clean-machine support (depends: owner approval to use CI minutes)
- [ ] T-18.1 Linux job: install, build, pytest
- [ ] T-18.2 Record platform results
- [ ] T-18 accept: green run on a clean runner

## T-19 Interface polish (depends: T-01)
- [ ] T-19.1 Readable region errors
- [ ] T-19.2 Keep trial label during search
- [ ] T-19.3 Rectangle keep regions and region preview
- [ ] T-19.4 Split the bundle
- [ ] T-19 accept: issues closed; browser test passes
