# AI evaluation framework

Question: does a predicted start reduce real compute while keeping validity? Looks do not count;
one good example does not count.

## Methods compared (same problem, material, loads, supports, stopping rule)
1. **Cold**: uniform start, full schedule (product default).
2. **Short control**: uniform start, short schedule, no AI. Separates the schedule effect from AI.
3. **Nearest neighbour**: closest training case as start, short schedule.
4. **U-Net ensemble**, short schedule, including the disagreement fallback.

## Metrics

| Metric | Definition | In `ml/evaluate.py` |
| --- | --- | --- |
| Compliance gap | c / c_cold - 1 (2D) | yes |
| Iterations; reduction vs cold | per case | yes |
| Wall time incl. encoding and inference | single thread | yes |
| AI inference time | encode + predict | only inside total: **add** |
| Volume error | abs(volume - target) | yes |
| Mass / volume reduction | from CalculiX volume | **add** |
| Convergence | `converged` | yes |
| Connectivity loads-supports | kept elements share one body | yes |
| Max displacement, max von Mises, safety factor | CalculiX | **add** |
| Manufacturing violations | `manufacturing.check` | **add** |
| Reconstruction quality | compliance gap density vs CAD | **add** |
| Independent FEA agreement | as above, per method | **add** |
| Fallback rate | share with disagreement > 0.12 | benchmark parts only: **add** |

"add" items are task T-14. Until done, an evaluation cannot support ACCEPT.

## Statistics
Per family and pooled: median, 95th percentile, worst case, and paired differences against cold and
short. Give bootstrap 95 % confidence intervals (10,000 resamples of cases). Use at least 100 unseen
cases; with 40 the 95th percentile is essentially the second-worst case.

## Report
Use [templates/AI_EVALUATION_REPORT.md](templates/AI_EVALUATION_REPORT.md).
