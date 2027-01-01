---
name: topology-optimization
description: Change SIMP, density filter, projection, robust formulation, OC update, schedules or minimum-width behaviour.
---

# topology-optimization

## When to use
Anything touching `topopt.py`, keep regions, filter radius, convergence (tasks T-05, T-12, T-17).

## Files
`engine/topopt.py`, `engine/pipeline.py`, `tests/test_topopt.py`

## Concepts and conventions
Eroded design for objective, dilated volume constraint, intermediate design manufactured; boundary padding; passive regions; volume fraction refers to the whole part.

## Workflow
1. Read ALGORITHMS.md SIMP section
2. Check sensitivities by central differences for every new term
3. Run MBB reference (218.8, 2 %)
4. Run `python -m benchmarks.run` and compare compliance, iterations, checks

## Avoid
Raising iteration caps to fake convergence; tuning until one sample passes; a second optimizer module; reporting eroded compliance as the final value.

## Tests and acceptance
`tests/test_topopt.py` pass (gradient rel 1e-4, volume +/-0.005); benchmarks explained.

## Expected output
Change plus before/after benchmark table.
