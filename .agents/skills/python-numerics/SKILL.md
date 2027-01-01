---
name: python-numerics
description: Write or change NumPy/SciPy numerical code in engine/ (vectorisation, sparse matrices, units, reproducibility).
---

# python-numerics

## When to use
Editing any numerical code under `engine/` or `ml/`.

## Files
`engine/*.py`, `requirements.txt`

## Concepts and conventions
Units mm, N, MPa. Arrays per element are `(ne,)`, dofs `2*node` (x) and `2*node+1` (y). Sparse assembly by COO triplets. Invalid input raises `ModelError`/`GeometryError` (subclasses of ValueError) so the worker shows it.

## Workflow
1. Write a small case with a known answer
2. Vectorise with einsum/index arrays; no Python loop over elements
3. Check shapes, dtypes and conservation (forces, volume)
4. Time on the bracket (about 15k elements)

## Avoid
Dense stiffness matrices; silent NaN; changing units; catching broad exceptions to hide failures; engineering code in `api/` or `web/`.

## Tests and acceptance
`python -m pytest -m "not ccx"` passes; new behaviour has a test with an analytical or reference value.

## Expected output
Small diff plus test.
