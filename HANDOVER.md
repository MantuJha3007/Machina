# Handover

## 1. What it is
See [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md). Repository:
https://github.com/Hemant-gupta2006/lightweight-design-workspace (private). Working branch
`feat/prototype` (default branch); `main` holds only the first commit.

## 2. What is built
[PROJECT_STATUS.md](PROJECT_STATUS.md).

## 3. How it works
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/ENGINEERING_PIPELINE.md](docs/ENGINEERING_PIPELINE.md),
[docs/ALGORITHMS.md](docs/ALGORITHMS.md).

## 4-5. Install, run, test
[docs/ENVIRONMENT_SETUP.md](docs/ENVIRONMENT_SETUP.md), [docs/BUILD_AND_RUN.md](docs/BUILD_AND_RUN.md),
[docs/TESTING_STRATEGY.md](docs/TESTING_STRATEGY.md).

## 6. Broken or incomplete
[KNOWN_ISSUES.md](KNOWN_ISSUES.md). Top items: rotated parts display wrongly (K-01), force axes
are part-local (K-02), cantilever sample fails the wall check (K-05), AI never trained.

## 7-8. Next work and files
Start with **T-01**. Queue: [docs/AGENT_TASK_QUEUE.md](docs/AGENT_TASK_QUEUE.md); full plan with
files: [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md).

## 9. Engineering assumptions to preserve
- 2.5D scope; units mm, N, MPa.
- Verification stays independent of the optimizer's solver.
- A failed check is shown as failed; limits and tests are not relaxed to pass.
- Unverified things stay labelled `not checked`. Reports keep their caveats.
- AI proposes only a start design.
- Material values are unconfirmed handbook figures.

## 10. How to verify a change
`python -m pytest`, then `python -m benchmarks.run` for engine changes; compare with
[docs/VALIDATION_AND_BENCHMARKS.md](docs/VALIDATION_AND_BENCHMARKS.md).

## 11. Never without the owner's permission
Push to `main` or merge into it; deploy or expose on a network; make the repository public; spend
money or add paid services; use customer CAD for training or send it anywhere; start AI training;
widen the scope to general 3D; delete data or tests.

## Working with the owner
Hemant prefers plain, short explanations and visible outputs (figures, the running app). He asked
for smaller runs rather than very large ones, and chose to skip the AI experiment on 2027-01-01.

## This machine
Repository: `D:\Download\lightweight-design\lwd` (open this folder, not its parent). A ready virtual
environment is at `C:\Users\Hemant\.venvs\lwd`. `web/node_modules` is absent there until `npm ci`.
`data/` holds local runs copied from an earlier location (K-03).
