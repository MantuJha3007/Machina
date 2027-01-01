# Known bugs and limitations

## Open defects

- **The cantilever sample fails the minimum-wall check.** The optimizer leaves members or tips
  narrower than the 4 mm limit (see `benchmarks/RESULTS.md`). The density filter encourages a
  minimum width but does not guarantee it; the check catches it and the run is marked failed.

## Engineering limits

- Constant-thickness parts, in-plane loads only. No general 3D topology optimization.
- Linear static analysis. Buckling, fatigue, vibration, contact, thermal and out-of-plane loads
  are not analysed. Thin members can buckle even when every listed check passes.
- Supports are fully fixed faces (a bolt hole is fixed all round), stiffer than a real joint.
- The optimizer minimises compliance at a chosen volume. Displacement and stress limits are
  checked afterwards, not optimized for.
- No physical test and no comparison with a commercial solver has been done. The second solver
  shares the CAD geometry and the load and support definition.
- Material values are typical handbook figures; confirm them against a datasheet.
- Manufacturing checks work on a raster of the outline; features near its resolution
  (0.1 to 0.25 mm) can be missed or over-reported.

## CAD

- Input must be one valid solid with two identical flat faces and perpendicular walls (no
  chamfers, countersinks, pockets or edge fillets).
- New cut walls in the exported STEP are short flat facets, not smooth arcs or splines. Redraw
  them before drawing release.
- The export was reopened with the same CAD kernel (Open CASCADE) only, not with other CAD systems.

## Application

- Single user, local, no login. One run at a time.
- Cancel waits for the current CalculiX solve to finish.
- Runs cannot be deleted from the interface; remove `data/app` to clear them.
- The interface polls; the server's event-stream endpoint is not used by it.
- Keep-solid and keep-empty regions can be added as circles in the interface (the API also takes
  rectangles). They are not drawn by clicking.
- Tested on Windows 11 with Edge. Not tested on Linux or macOS.
- The browser bundle is about 1.2 MB, unsplit.

## AI warm start

- Experimental. Trained only on synthetic problems at 1 mm cells with one filter radius, so the
  sample parts (other sizes and radii) are outside the training data.
- The prediction is only a starting point; every design shown comes from the physics optimizer.

## Differences from the approved blueprint

- One `runs` table with results as files, not separate results, checks and artifacts tables.
- Geometry upload and sample-part endpoints differ in shape.
- The AI ensemble has 3 members, not 5, and fewer than 2,500 training cases.
- 3D optimization was not attempted (out of scope for this version).
