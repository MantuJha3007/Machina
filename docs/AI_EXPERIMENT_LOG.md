# AI experiment log

## Format
```
### EXP-NNN
Date:            Git commit:          Model version:       Dataset version:
Hardware:        Configuration:       Random seeds:
Baseline results:                     AI-assisted results:
Metrics:         Runtime:             Test outcomes:       Failure details:
Conclusion:
```

## Entries

### EXP-000 (attempted dataset generation)
Date 2027-01-01; commit around `61d29c8`; command `python -m ml.generate --train 2400 --workers 12`
on an i7-12700. Stopped after at least 500 cases; **nothing saved**. No model, no metrics.

### SMOKE-001 (code check, not an experiment)
Date 2027-01-01; commit `504d3bf`. 6 generated cases in a temporary folder, 1 model, 1 epoch.
`train_one`, `initial_design` (returned 9260 values for the robot link) and `evaluate.main
--per-family 1` ran to completion. Outputs discarded. **Performance: NOT MEASURED.** A model
trained on 4 samples says nothing about quality.
