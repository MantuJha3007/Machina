# Engineering methodology

Units: mm, N, MPa, tonne-free (mass is computed from volume and density in kg).

## Scope

A 2.5D prismatic part: two identical flat faces joined by perpendicular walls. Loads and supports
act on side faces, in the plane of the plate. The shape is optimized in that plane; thickness is
constant.

## Optimizer model

- 4-node plane-stress elements on a square grid (default 1 mm). An element belongs to the part if
  its centre is inside the outline.
- Supports fix both displacement components of the nodes on the chosen edges. A load is spread
  uniformly along its edges.
- Material interpolation (SIMP): `E(rho) = E0 (1e-9 + rho^p (1 - 1e-9))`, `p` raised 1, 2, 3.
- Objective: minimise compliance `F.U` at a fixed volume fraction of the whole part.
- Sensitivities are analytic and tested against central finite differences.
- Update: optimality criteria with bisection on the volume multiplier and per-variable move limits.
- Converged: largest density change below 0.01 in the last stage.

### Minimum width

A cone density filter with radius `max(minimum wall, tool width, 2 x element size)`, then a
Heaviside projection sharpened in stages (beta 1 to 16). The *eroded* design (threshold 0.7) is
optimized while the volume of the *dilated* design (0.3) is constrained, and the middle design
(0.5) is manufactured (Wang, Lazarov and Sigmund 2011). Outside the part counts as void in the
filter (Clausen and Andreassen 2017). This encourages, but does not guarantee, the minimum width;
the separate manufacturing check measures the result.

Because the objective is the slimmer eroded design, the convergence chart lies above the
compliance of the final part.

### Passive regions

Material within `max(4 mm, 1.2 x wall)` of support edges, load edges and holes is kept. Users can
add keep-solid and keep-empty circles.

## Rebuilding CAD

The density field is contoured at 0.5, smoothed, simplified (tolerance 0.2 element), extruded and
intersected with the original solid. Original walls and holes stay exact. New cut walls are short
flat facets, not arcs or splines. Holes smaller than twice the area of a tool-sized circle are
filled. If the result has several bodies the largest is exported and the connectivity check fails.

## Independent verification

| | Optimizer | Verification |
| --- | --- | --- |
| Mesh | square grid | Netgen unstructured, from the exported CAD |
| Element | 4-node plane stress | 10-node 3D tetrahedron (C3D10) |
| Assembly and solver | this project, SciPy | CalculiX 2.20 |

Shared: the CAD geometry, the material constants and the choice of loaded and fixed faces. An
error in those inputs is **not** caught by this comparison, and agreement between two linear
solvers says nothing about whether linear analysis fits the real part.

Reported:

- maximum displacement and compliance;
- von Mises stress away from supports and loads (excluding `max(3 mm, wall/2)`), and the peak
  including them. Sharp corners and fixed faces produce stresses that grow with mesh refinement;
- safety factor = yield / von Mises outside the exclusion zone;
- change of maximum displacement when the mesh is refined (size x 0.65), required below 2 %;
- compliance gap between the density model and the rebuilt part, required below 10 %;
- the same part made from a thinner plate of equal mass, as a fair reference.

"Independently verified" means every automated check passed. It is not a certification.

## Manufacturing checks

Measured on a raster of the exported outline: thin walls by morphological opening, narrow slots
and sharp inside corners by closing. Corners already sharp in the uploaded part are reported as a
warning. Buckling, fatigue, vibration, bolted-joint contact and out-of-plane loads are listed as
**not checked**.

## Lightest passing design

Four runs, bisecting the volume fraction between 0.15 and 0.85, keeping the lightest run that
passes all checks. It is a coarse search, not a mass minimisation with constraints.
