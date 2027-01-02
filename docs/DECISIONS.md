# Decisions

| # | Decision | Rejected | Reason |
| --- | --- | --- | --- |
| D1 | First scope is 2.5D prismatic parts, in-plane loads | unrestricted 3D | verifiable with modest compute; matches cut and milled plates. Agreed with the owner; do not widen silently |
| D2 | Own Q4 solver on a square grid | external FEM library in the loop | speed and exact sensitivities; scikit-fem is used as a test reference |
| D3 | SIMP with OC | MMA (`mmapy` is GPL-3) | one constraint is enough for OC |
| D4 | Robust eroded/dilated formulation and boundary padding | plain density filter | plain filter left members below the wall limit |
| D5 | Verify with Netgen + CalculiX | reuse own solver; Gmsh (GPL) | real independence; licence |
| D6 | CalculiX as a separate program via stdin | linking; volume mounts | licence separation; works with any Docker setup |
| D7 | Rebuild = original solid intersected with extruded contours | mesh-to-CAD surface fitting | original walls and holes stay exact |
| D8 | SQLite + one worker process | broker, microservices, cloud | local prototype |
| D9 | UI polls | SSE | simpler; the SSE endpoint exists |
| D10 | AI only proposes a start design; physics decides | AI output as a design | safety and honesty |
| D11 | Failing checks are reported, never tuned away | relaxing limits for the cantilever | evidence over appearance |
| D12 | Frontend migrated to Next.js 16 (TypeScript, App Router, `output: 'export'`) serving `web/out/` from FastAPI | extra Node server in `run_app.py` | keeps local single-command startup while matching target stack and adding redesigned dark/light CAD workspace |
| D13 | Periwinkle editorial landing page (`web/src/app/landing.css` + `page.tsx`, Jura/Plus Jakarta Sans/JetBrains Mono) and `.agents/skills/periwinkle-editorial-landing` skill | rewriting shared `globals.css` or repeating 3-card SaaS rows | isolates landing aesthetic from the dark CAD workspace while enforcing distinct layouts per section and preserving honest benchmark/scope data |

## Open decisions (owner's call)
1. Optimizer for stress/displacement constraints (write MMA from the literature, or another permissive implementation).
2. Whether the AI warm start is worth training at all (it was dropped on 2027-01-01).
3. Smooth CAD reconstruction approach.
4. Product licence, and legal review of LGPL components before distribution.
5. Which commercial or physical reference to validate against.
