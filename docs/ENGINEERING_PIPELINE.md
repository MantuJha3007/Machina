# Engineering pipeline

Implemented in `engine/pipeline.py::run`. Units: mm, N, MPa; mass in kg from volume and density.
Equations are in [ALGORITHMS.md](ALGORITHMS.md).

## 1. CAD input (`geometry.py`)
One valid solid, constant thickness: two identical planar caps and all other faces perpendicular.
Rejects: non-STEP, over 20 MB, several solids, invalid solid, non-prismatic shape. The thinnest
qualifying axis is the thickness. The cap outline becomes loops and edges in a local frame
(origin, U, V, W). U is global X projected into the plane (global Y if the normal is near X).
**Forces are given in (U, V)**, which equals global (X, Y) only for parts drawn in the XY plane.
Curves are sampled about every 0.5 mm.

## 2. Setup
Material, supports (side faces), loads (side faces plus in-plane force), limits, keep regions.
`validate_setup` checks ranges and edge ids.

## 3. Optimizer mesh (`fea.Grid`)
Square cells of side h; a cell is active if its centre is inside the outline. Pieces joined only at
corners are rejected. Boundary faces are assigned to the nearest CAD edge.

## 4. Baseline
2D solve of the solid part, and 3D verification of it (`verify.analyse`).

## 5. Optimization (`topopt.Simp`)
Keep-solid: within `max(4, 1.2*min_wall)` mm (`keep_margin_mm`) of support edges, load edges and
circular holes, plus user regions. Filter radius `max(min_wall, tool_diameter, 2h)`. Robust
formulation and boundary padding on. A start design may be passed (`x0`), which selects the short
schedule.

## 6. Reconstruction (`rebuild.py`)
Contour at 0.5, smooth, simplify (0.2h), fill holes smaller than twice a tool-sized circle,
extrude, intersect with the original solid, keep the largest body.

## 7. Independent verification (`verify.py`)
STEP -> Netgen second-order tets (C3D10) -> CalculiX. Mesh size `max(2, min(thickness/2,
min_wall/1.5))` mm, then again at 0.65 of that. Also the original outline squashed to the same
volume ("thinner plate").

## 8. Limits (pass/fail)
Displacement, safety factor outside the exclusion zone, mesh change < 2 %, optimizer converged,
compliance gap between density model and rebuilt part < 10 %. All use the fine mesh.

## 9. Manufacturing checks (`manufacturing.py`)
Connectivity, minimum wall, slot width, inside radius (new cuts fail; already present in the input
is a warning). Buckling, fatigue, modal, contact, out-of-plane: always `not checked`.

## 10. Outputs
Status `Independently verified` only if nothing failed, else `Checks failed`. STEP, STL, PDF,
result.json. `run_search` repeats the run while bisecting the volume fraction (4 trials).
