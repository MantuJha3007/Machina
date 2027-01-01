# How AI may take part in design

**Rule: the AI proposes a starting point. Physics optimization and independent verification decide.
The AI never declares a design safe, and its output is never exported directly.**

## Inputs (implemented, `ml/common.py::encode`)
64 x 128 image, 8 channels; parts larger than the canvas are shrunk.

| Ch | Content |
| --- | --- |
| 0 | part mask (geometry) |
| 1 | keep-solid mask |
| 2 | supported elements |
| 3, 4 | load on element, x and y, scaled by the largest nodal force component |
| 5 | target volume fraction |
| 6 | log strain energy of one analysis of the uniform start design (physics feature) |
| 7 | shrink factor / 4 |

**Not encoded:** material (compliance layouts do not depend on E for one material; nu is nearly
constant), filter radius, manufacturing limits, absolute size beyond channel 7, keep-empty regions
(they only appear as optimizer constraints). A model trained at one filter radius should not be
assumed valid at another.

## Output
One value in [0,1] per canvas cell: the optimizer's **design variables** x (before filtering and
projection), not a finished density.

## Interaction with SIMP
`from_image` samples the prediction onto the elements; `Simp.run(x0=..., schedule=SHORT_SCHEDULE)`
forces passive regions, then optimizes until its own convergence test. If ensemble disagreement
(mean standard deviation over the part) exceeds 0.12, `initial_design` returns `None` and a normal
cold start runs; `result.warm_start.used` is `false`.

## Reconstruction and validation
Identical to a non-AI run: contour, boolean with the original solid, CalculiX, limits, checks. See
[ENGINEERING_PIPELINE.md](ENGINEERING_PIPELINE.md).

## Invalid or disconnected outputs
A bad start is corrected by the optimizer or the run fails the connectivity, convergence or limit
checks. A failed run is shown as failed. Do not repair predictions by hand, relax checks, or retry
until one passes without recording every attempt.

## Disclosure (gap)
The UI states when a run was warm-started. The PDF report and `result.json` do not record a model
version, and the PDF does not mention AI. Both must be added before any trained model ships.
