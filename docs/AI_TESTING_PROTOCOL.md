# AI testing protocol

Status of all AI-specific tests: **NOT RUN** (no model, no AI test file). Create them in
`tests/test_ml.py`, skipped when torch is absent. Record results per model version.

| Group | Case | Expected |
| --- | --- | --- |
| Input | invalid STEP with `optimize_ai` | run fails with the CAD message |
| Input | part larger than canvas; tiny part | encodes; finite values |
| Input | every material; extreme force, volume fraction 0.1 and 0.9 | runs or clear error |
| Input | several supports and loads, each load direction | encoding matches hand-built expectation |
| Input | mirrored problem | channel 4 sign flips; prediction approximately mirrors |
| Generation | output range and shape | [0,1], one value per element |
| Generation | all-zero, all-one, random and disconnected x0 | optimizer output valid or run reported failed |
| Generation | ensemble disagreement above limit | `None`, cold start, `used=false` |
| Generation | thin members, missing load path, rule violations | caught by checks, never passed |
| Physics | CalculiX displacement, stress, volume/mass, connectivity | same limits as non-AI |
| Physics | two mesh resolutions; density vs rebuilt part | within pipeline limits |
| Robustness | unseen families; load directions; volume fractions; element sizes 0.5-2 | metrics recorded |
| Robustness | repeated runs, training seeds | spread reported |
| Robustness | multiple load cases | not supported by the product |
| Regression | fixed suite: three sample parts plus fixed seeds per family | no case gets worse than the previous model beyond 2 % compliance or newly fails a check |

Procedure: (1) `python -m pytest`; (2) record commit, model and dataset versions; (3) `python -m
ml.evaluate`; (4) copy outputs to a versioned folder; (5) update log, failure records, model card;
(6) write the report and a decision.
