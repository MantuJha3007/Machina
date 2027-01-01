# Final results and scorecard (1 January 2027)

## Test results

57 automated tests pass on Windows 11 (56 engine, API and integration tests, plus 1 browser
workflow test in Microsoft Edge). Code coverage was not measured.

A separate install from a fresh clone was started; the interface build and the CalculiX image
built, but the run was stopped before its tests finished. A clean install is therefore **not
confirmed**.

## Benchmarks and solver comparison

Full tables: [benchmarks/RESULTS.md](../benchmarks/RESULTS.md). Demo figures:
[demo/DEMO_GUIDE.md](../demo/DEMO_GUIDE.md).

| Sample | Mass saving | 2D solver vs CalculiX (solid part) | Status |
| --- | --- | --- | --- |
| Wall bracket | 59.8 % | 0.07 % | passes all automated checks |
| Robot link | 44.4 % | 2.27 % | passes all automated checks |
| Cantilever | 48.2 % | 0.36 % (beam theory 0.06 %) | fails minimum wall width |

## AI warm start

Not run. No model was trained and there are no AI results: see [ml/RESULTS.md](../ml/RESULTS.md).

## What works, what does not

**Works:** STEP import and export, materials, supports and loads, baseline analysis, SIMP
optimization with live view, CAD rebuild, CalculiX verification, manufacturing checks,
comparison, lightest-design search, PDF report, web interface.

**Incomplete:** AI warm start (code only), confirmed clean install.

**Not engineering-validated:** everything. No physical test, no commercial-solver comparison.

## Scorecard

Self-assessed, out of 10, for a prototype.

| Area | Score | Reason |
| --- | --- | --- |
| Engineering correctness | 7 | Matches beam theory and CalculiX on solid parts; linear static only; no physical test |
| Optimization quality | 6 | Good savings on two samples; cantilever fails the wall check |
| CAD functionality | 5 | STEP round trip works; flat parts only; new walls are short flat facets; not opened in other CAD |
| Independent verification | 8 | Different mesh, element and solver; shares geometry and load definition |
| AI performance | 0 | Not trained or measured |
| Frontend and usability | 7 | Full workflow passes in a real browser; no user testing |
| Test coverage | 7 | 57 tests across engine, API and browser; coverage not measured |
| Overall prototype readiness | 6 | Fit to demonstrate; not fit to release parts |

See [LIMITATIONS.md](LIMITATIONS.md) for known defects.
