---
name: engineering-testing
description: Add or run tests, benchmarks and numerical validation.
---

# engineering-testing

## When to use
Before and after any change; validation tasks (T-08, T-11).

## Files
`tests/`, `benchmarks/`, `pytest.ini`, `docs/TESTING_STRATEGY.md`

## Concepts and conventions
Prefer exact or published references; `ccx` marker needs Docker; benchmarks write a generated file.

## Workflow
1. Run the suite to get a baseline
2. Add a failing test
3. Fix
4. Run full suite and benchmarks; record actual numbers

## Avoid
Weakening or deleting tests; editing generated results by hand; reporting tests you did not run.

## Tests and acceptance
Full suite passes (57 at handover).

## Expected output
Command and its real output summary.
