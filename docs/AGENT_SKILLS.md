# Agent skills

Antigravity discovers project skills in `.agents/skills/<name>/SKILL.md` and loads one when its description matches the task (or on `/<name>`).

| Skill | Use for |
| --- | --- |
| [python-numerics](../.agents/skills/python-numerics/SKILL.md) | Write or change NumPy/SciPy numerical code in engine/ (vectorisation, sparse matrices, units, reproducibility). |
| [fem-mechanics](../.agents/skills/fem-mechanics/SKILL.md) | Change or verify the 2D plane-stress finite element solver, boundary conditions, loads or stress recovery. |
| [topology-optimization](../.agents/skills/topology-optimization/SKILL.md) | Change SIMP, density filter, projection, robust formulation, OC update, schedules or minimum-width behaviour. |
| [cad-step-geometry](../.agents/skills/cad-step-geometry/SKILL.md) | Work on STEP import, prismatic-part detection, profile extraction, frames, or STEP/STL export. |
| [mesh-and-reconstruction](../.agents/skills/mesh-and-reconstruction/SKILL.md) | Change how density fields become CAD solids, or meshing of grids and tetrahedra. |
| [independent-verification](../.agents/skills/independent-verification/SKILL.md) | Work on the CalculiX/Netgen verification, limits, safety factor or mesh-refinement check. |
| [fastapi-backend](../.agents/skills/fastapi-backend/SKILL.md) | Change HTTP endpoints, validation, SQLite storage or the worker. |
| [react-three-frontend](../.agents/skills/react-three-frontend/SKILL.md) | Change the React interface or the three.js viewer. |
| [periwinkle-editorial-landing](../.agents/skills/periwinkle-editorial-landing/SKILL.md) | Style, typography, and multi-layout sections for the Machina landing page (`web/src/app/page.tsx`). |
| [ml-experimentation](../.agents/skills/ml-experimentation/SKILL.md) | Work on the warm-start data, model, training or evaluation in ml/. |
| [engineering-testing](../.agents/skills/engineering-testing/SKILL.md) | Add or run tests, benchmarks and numerical validation. |
| [debug-review-regression](../.agents/skills/debug-review-regression/SKILL.md) | Diagnose a failure, review a diff, or guard against regressions. |

Conventions checked on 2027-01-01 against https://antigravity.google/docs/skills , /docs/rules and /docs/customization-discovery/. Loading in Antigravity itself was not tested.
