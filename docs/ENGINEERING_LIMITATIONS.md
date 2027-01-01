# Engineering limitations

## What a passing run does show
For the stated loads, fixed faces and material, linear static analysis in two separate
implementations predicts displacement and stress (outside the exclusion zone) within the limits,
the displacement is stable under one mesh refinement, and the outline passes the raster checks.

## What it does not show
It is **not** a safety verification. Not analysed: buckling, fatigue, vibration, impact, thermal,
creep, contact, bolt preload, out-of-plane loads, manufacturing defects, material scatter.

## Simplifications
- 2.5D only: constant thickness, in-plane loads. The optimizer is plane stress.
- Supports are fully fixed faces; a bolt hole is fixed all round, stiffer than reality.
- One load case. Forces are spread uniformly over the chosen faces.
- Optimizer minimises compliance at a set volume; limits are only checked afterwards.
- Peak stresses at fixed faces and sharp corners grow with refinement and are excluded from the
  safety factor (both values are reported).
- Material values are handbook figures, not certified data.
- Netgen meshes are not identical between runs; stresses vary a few percent (bracket safety factor
  observed 4.69 to 4.81).
- The two solvers share the CAD geometry, material constants and load definition; an error there
  is invisible to the comparison.
- No physical test and no commercial-solver comparison.

Never remove these caveats from reports or the interface without the evidence that retires them.
