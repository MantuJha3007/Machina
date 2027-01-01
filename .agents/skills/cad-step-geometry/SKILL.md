---
name: cad-step-geometry
description: Work on STEP import, prismatic-part detection, profile extraction, frames, or STEP/STL export.
---

# cad-step-geometry

## When to use
Upload failures, coordinate frames, tasks T-01, T-02, T-07.

## Files
`engine/geometry.py`, `engine/profile.py`, `engine/benchmarks.py`, `tests/test_geometry.py`

## Concepts and conventions
One valid solid; two identical caps; thickness = thinnest qualifying axis; local frame (origin,U,V,W) differs from CAD axes for parts not in XY. Find edges by geometry queries, never hard-coded ids.

## Workflow
1. Make a fixture with build123d
2. Round-trip it through STEP
3. Check area x thickness = volume
4. Test a rotated and translated copy

## Avoid
Assuming u=x, v=y; accepting non-prismatic parts by approximation; committing customer CAD.

## Tests and acceptance
`tests/test_geometry.py` pass; rotated parts give the same area and thickness.

## Expected output
Accepted profile or a specific rejection message.
