# Antigravity: take over the project

## Start
1. Open the repository root (the folder with `run_app.py`) as the workspace. Or clone:
   ```powershell
   git clone https://github.com/Hemant-gupta2006/lightweight-design-workspace.git
   ```
2. Read, in order: `AGENTS.md`, `HANDOVER.md`, `PROJECT_STATUS.md`, `KNOWN_ISSUES.md`,
   `docs/ARCHITECTURE.md`, `docs/ENGINEERING_PIPELINE.md`, `docs/AGENT_TASK_QUEUE.md`.
3. Set up ([ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md)), start Docker, run:
   ```powershell
   git status
   ```
   ```powershell
   .venv\Scripts\python.exe -m pytest
   ```
   Expect 57 passed (about 5-12 minutes). If not, fix the environment before changing code.
4. Start task **T-01** on a new branch:
   ```powershell
   git switch -c feat/T-01-mesh-frames
   ```

## Suggested first prompt
> Read AGENTS.md, HANDOVER.md and docs/AGENT_TASK_QUEUE.md. Run the tests. Then do T-01 from
> docs/IMPLEMENTATION_PLAN.md: write the failing test first, fix, run the full suite, update docs.
> Do not push or merge without asking me.

## Before any AI work
Read all of `docs/AI_*.md` and `docs/templates/AI_EVALUATION_REPORT.md` first. Follow the "AI work"
rules in `AGENTS.md`: understand `ml/` before changing it, reproducible experiments, baselines,
unseen families, physics validation, reject invalid output, save results, update the log and model
card, report honestly, never call an unverified design safe, never replace a validated algorithm
with a prediction without evidence. **Ask the owner before training.**

## Permissions
The "Never without the owner's permission" list in `AGENTS.md` applies.

## Not verified
These files follow Antigravity's published conventions (checked 2027-01-01); they have not been
loaded in Antigravity itself. Confirm that the rules and skills appear when you first open it.
