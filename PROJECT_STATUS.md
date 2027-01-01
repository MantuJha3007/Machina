# Project status (2027-01-01)

Verified by: 57 passing tests on a clean clone (Windows 11), the probes in KNOWN_ISSUES.md.

| Feature | Status | Note |
| --- | --- | --- |
| STEP upload and validation | completed | prismatic parts only; unit handling and chamfer cases untested |
| Material selection | completed | 4 fixed materials, values unconfirmed |
| Loads, supports, keep regions | partial | axes are part-local (K-02); circles only in UI |
| 2D FEM baseline | completed | |
| SIMP, filter, projection | partial | cantilever misses wall limit (K-05) |
| Live optimization view | completed | |
| Density, stress, displacement views | completed | |
| 3D mesh and Compare views | broken for parts outside XY (K-01), works for XY | |
| CAD reconstruction | partial | faceted new walls |
| STEP / STL / PDF export | completed | other CAD systems untested |
| CalculiX verification | completed | Docker path tested; native `LWD_CCX` path untested and misreported (K-04) |
| Displacement, stress, safety factor | completed | linear static only |
| Manufacturing checks | completed | raster-based |
| Original vs optimized | completed | |
| Lightest-design search | completed | tested on a small part only; not clicked through in the UI |
| Previous runs | completed | moving folders breaks new actions (K-03) |
| Delete / retention | missing | |
| Authentication | missing | local use only |
| AI warm start | untested for performance | code smoke test passed; no model, no results |
| Clean install | completed | Windows only |
| Linux / macOS | untested | |
| Physical or external validation | missing | |
