# AI benchmarks

Fixed suite: sample parts `cantilever`, `bracket`, `robot_link`, plus synthetic families with test
seeds from 1,000,001 (`ml/evaluate.py`). Do not change the suite without bumping its version
(current: suite v1).

| Case set | Cold | Short control | Nearest | U-Net |
| --- | --- | --- | --- | --- |
| Trained families | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| Unseen families | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| Sample parts | see note | NOT RUN | NOT RUN | NOT RUN |

Note: cold-start physics results for the sample parts (not an AI comparison) are in
[VALIDATION_AND_BENCHMARKS.md](VALIDATION_AND_BENCHMARKS.md): 126, 248 and 223 iterations.
