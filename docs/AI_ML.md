# AI/ML component

**Status: code written, never trained, not evaluated. No AI claim can be made.** The interface
hides its AI button while `ml/model/warmstart.pt` is missing. Smoke-test status of the code is in
[AI_EXPERIMENT_LOG.md](AI_EXPERIMENT_LOG.md).

Purpose: predict a starting design so that the SIMP optimizer needs fewer iterations.

| File | Role |
| --- | --- |
| `ml/problems.py` | synthetic 2D problem families (train and unseen) |
| `ml/common.py` | builds an optimizer for a problem; 8-channel image encoding |
| `ml/generate.py` | solves problems with the optimizer -> `ml/data/train.npz` |
| `ml/model.py` | U-Net (4 levels, base 24, GroupNorm, SiLU) |
| `ml/train.py` | trains the ensemble -> `ml/model/warmstart.pt`, `training_curves.json` |
| `ml/warmstart.py` | `initial_design(solid, settings)`; returns `None` if the models disagree |
| `ml/evaluate.py` | compares start methods -> `ml/RESULTS.md`, `results.json`, `benchmark_parts.json` (overwrites RESULTS.md) |

Integration: `worker/main.py` (mode `optimize_ai`) -> `initial_design` -> `pipeline.run(x0=...)`
-> short schedule -> the same rebuild, CalculiX verification and checks as any run.

Read next: [AI_GENERATION_GUIDELINES.md](AI_GENERATION_GUIDELINES.md),
[AI_DATASET_GUIDELINES.md](AI_DATASET_GUIDELINES.md),
[AI_MODEL_TRAINING_GUIDELINES.md](AI_MODEL_TRAINING_GUIDELINES.md),
[AI_EVALUATION_FRAMEWORK.md](AI_EVALUATION_FRAMEWORK.md),
[AI_TESTING_PROTOCOL.md](AI_TESTING_PROTOCOL.md),
[AI_ACCEPTANCE_CRITERIA.md](AI_ACCEPTANCE_CRITERIA.md).
