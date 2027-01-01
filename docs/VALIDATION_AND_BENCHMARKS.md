# Validation and benchmarks

Generated tables with every check: [../benchmarks/RESULTS.md](../benchmarks/RESULTS.md).

| Reference | Expected | Actual | Evidence |
| --- | --- | --- | --- |
| Timoshenko cantilever tip deflection | 0.5851 mm | 2D 0.5854 mm (0.06 %) | `test_fea.py`, benchmarks |
| MBB beam, 88-line setup (value reported by re-implementations, not a primary source) | 218.8 within 2 % | passes | `test_topopt.py` |
| Uniaxial bar in CalculiX | exact | within 1e-3 (disp), 1e-2 (stress) | `test_verify.py` |
| 2D solver vs CalculiX, solid parts | within 5 % | 0.36 %, 0.07 %, 2.27 % | benchmarks |
| Gradients vs finite differences | rel 1e-4 | passes | `test_topopt.py` |

| Sample | Mass g | Max disp. mm (limit) | Safety factor | Iterations | Status |
| --- | --- | --- | --- | --- | --- |
| Cantilever | 108.0 -> 56.0 | 1.001 (1.5) | 3.72 | 126 | fails minimum wall |
| Wall bracket | 242.6 -> 97.6 | 0.187 (0.2) | 4.81 | 248 | passes automated checks |
| Robot link | 200.3 -> 111.4 | 0.132 (0.2) | 9.30 | 223 | passes automated checks |

Extra demo (not in the benchmark runner): two-foot beam 160.4 -> 64.3 g, passes (`demo/`).

Not done: physical testing; comparison with a commercial or second external solver on optimized
parts; three-level convergence study; CAD interoperability check.

## Self-assessed readiness (out of 10)
Engineering correctness 7, optimization quality 6, CAD functionality 5, independent verification 8,
AI performance 0 (not run), frontend 7, test coverage 7 (line coverage measured only without Docker: 73 %), overall
prototype 6. These are the previous agent's judgement, not a measurement.
