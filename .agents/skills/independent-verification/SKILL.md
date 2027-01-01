---
name: independent-verification
description: Work on the CalculiX/Netgen verification, limits, safety factor or mesh-refinement check.
---

# independent-verification

## When to use
Changes to `verify.py`, solver availability, stress evaluation.

## Files
`engine/verify.py`, `infra/ccx.Dockerfile`, `tests/test_verify.py`

## Concepts and conventions
C3D10; consistent traction puts load on mid-side nodes; deck via stdin to `lwd-ccx`; safety factor excludes max(3, wall/2) mm around BCs; must not import fea or topopt.

## Workflow
1. Confirm `docker image inspect lwd-ccx`
2. Change deck or parser
3. Check uniaxial bar exact solution
4. Check 2D vs 3D agreement and bracket pipeline

## Avoid
Sharing solver code with the optimizer; reading failed output as results; hiding peak stress; calling a pass a certification.

## Tests and acceptance
`tests/test_verify.py` pass (bar: displacement rel 1e-3, stress 1e-2).

## Expected output
Numbers labelled by solver, plus pass/fail limits.
