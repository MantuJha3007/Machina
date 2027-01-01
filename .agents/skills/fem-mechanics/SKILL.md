---
name: fem-mechanics
description: Change or verify the 2D plane-stress finite element solver, boundary conditions, loads or stress recovery.
---

# fem-mechanics

## When to use
Work on `fea.py`, supports, loads, stresses, reactions, mesh behaviour.

## Files
`engine/fea.py`, `engine/profile.py`, `tests/test_fea.py`, `docs/ALGORITHMS.md`

## Concepts and conventions
Q4 on a square grid; one `k0` scaled by E_e; SuperLU symmetric mode; supports fix both dofs of edge nodes; load total split over faces; three rigid-body modes must be removed.

## Workflow
1. State the expected analytical result
2. Change code
3. Run patch test, rigid-body, reaction balance, Timoshenko and scikit-fem comparisons
4. Update ALGORITHMS.md

## Avoid
Judging by pictures; trusting peak stress at fixed corners; loosening tolerances in tests.

## Tests and acceptance
`tests/test_fea.py` all pass with unchanged tolerances (cantilever within 2 % of beam theory); 2D vs CalculiX test within 5 %.

## Expected output
Verified solver change with numbers quoted.
