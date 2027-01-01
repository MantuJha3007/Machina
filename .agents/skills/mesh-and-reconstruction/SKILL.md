---
name: mesh-and-reconstruction
description: Change how density fields become CAD solids, or meshing of grids and tetrahedra.
---

# mesh-and-reconstruction

## When to use
Reconstruction quality (T-06), holes, connectivity, mesh size (T-08).

## Files
`engine/rebuild.py`, `engine/verify.py::mesh_solid`, `engine/manufacturing.py`

## Concepts and conventions
Contour at 0.5; smooth; simplify 0.2h; intersect with original so original walls stay exact; largest body kept, pieces>1 fails. Netgen mid-edge node order is remapped to CalculiX order.

## Workflow
1. Reproduce on a stored density
2. Change contour or fitting
3. Check validity, single solid, volume, STEP reopen
4. Rerun manufacturing checks and CalculiX gap (<10 %)

## Avoid
Editing density to hide a bad shape; dropping bodies silently; skipping checks on the exported solid.

## Tests and acceptance
`tests/test_geometry.py`, `tests/test_verify.py` pass.

## Expected output
Valid solid with reported volume and face count.
