# AI acceptance criteria (provisional; none measured)

Judged on **unseen** families, at least 100 cases, against cold start AND the short control.

| # | Criterion | Target |
| --- | --- | --- |
| A1 | Median iteration reduction vs cold | >= 30 % |
| A2 | 95th-percentile compliance gap vs cold | <= 5 % |
| A3 | Invalid or disconnected design passing validation | 0 |
| A4 | Engineering limits and manufacturing checks | no case fails that passes with cold start |
| A5 | Median wall-time reduction incl. inference | >= 25 % vs cold |
| A6 | Better than short control | >= 10 % fewer iterations, or 95th-percentile gap 2 points lower |
| A7 | Convergence rate | not below cold |

**ACCEPT** only if all pass with confidence intervals reported. **REJECT** if A3 or A4 fails, or
there is no gain over the short control. Otherwise **NEEDS MORE TESTING**. On REJECT keep the
conventional optimizer and remove or hide the AI path.

## Changes from the first proposal, and why
- A6 added: the short schedule is capped at 240 iterations against 370 for cold, so some saving is
  available with no AI.
- A5 given a number: fewer iterations is not the goal, less time is.
- Minimum sample size: a 95th percentile needs it.

`ml/evaluate.py` currently checks only A1, A2, A3 (connectivity only) and A6; A4, A5, A7 and the
confidence intervals are missing (T-14).
