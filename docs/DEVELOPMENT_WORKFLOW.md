# Development workflow

1. Update from `feat/prototype`; create `feat/<task-id>-<short-name>`.
2. Read the task in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) and the files it names.
3. Write or extend the test that shows the problem or the new behaviour.
4. Make the smallest change. Run the nearest tests:
   ```powershell
   .venv\Scripts\python.exe -m pytest tests/test_fea.py -q
   ```
   Without Docker: `pytest -m "not ccx"`.
5. Full suite before finishing: `python -m pytest`. Engine changes: also `python -m benchmarks.run`
   and explain every changed number.
6. Update docs, [PROJECT_STATUS.md](../PROJECT_STATUS.md), [CHANGELOG.md](../CHANGELOG.md).
7. Commit with a message saying what and why. Ask before merging to `main` or pushing.

## Debugging
Worker output is on the console; a failed run stores its reason in `runs.error`. A run's files are
in `data/app/runs/<id>/`. Call `engine.pipeline.run(solid, setup, outdir)` directly to debug without
the server. CalculiX errors are in the `VerificationError` text. For the UI use browser developer
tools and `tests/test_ui.py` with `LWD_SHOTS`.

## Review checklist
Units and axes right; no engineering computation in the UI; independence of verification kept; new
inputs validated; failure path tested; no weakened tolerance; docs updated; no customer data or
large binaries committed.
