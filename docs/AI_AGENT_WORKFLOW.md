# Agent workflow

1. **Inspect**: `git status`, `git log`, the task, its files, its skill.
2. **Baseline**: run the relevant tests and note the result before editing.
3. **Plan**: state files, test and risk in a few lines. Ask only for decisions that are the owner's.
4. **Implement** in small steps; test each step.
5. **Debug** from the root cause; add a regression test.
6. **Verify**: full `pytest`; benchmarks for engine changes; look at the UI for UI changes.
7. **Document**: status, issues, changelog, decisions, affected docs, task queue state.
8. **Report**: what changed, real test output, what is unverified, next task.

Generated files (`benchmarks/RESULTS.md`, `docs/DEPENDENCY_LICENSES.md`, plan/queue tables) must be
regenerated or edited consistently, never with invented values.
