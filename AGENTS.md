# Instructions for coding agents

Project: topology optimization prototype for flat machine parts. Read [HANDOVER.md](HANDOVER.md),
[PROJECT_STATUS.md](PROJECT_STATUS.md), [KNOWN_ISSUES.md](KNOWN_ISSUES.md), then the docs for your
task ([docs/README.md](docs/README.md)). Next task: [docs/AGENT_TASK_QUEUE.md](docs/AGENT_TASK_QUEUE.md).

## Commands (repository root, PowerShell)
```powershell
.venv\Scripts\python.exe -m pytest
```
```powershell
.venv\Scripts\python.exe run_app.py
```
```powershell
npm run build --prefix web
```
Setup: [docs/ENVIRONMENT_SETUP.md](docs/ENVIRONMENT_SETUP.md). On the author's machine the
environment is `C:\Users\Hemant\.venvs\lwd` instead of `.venv`.

## Rules
- Audit before changing existing code; read the relevant documentation first.
- Preserve working functionality. Do not rewrite the project or create duplicate or competing modules.
- Never invent features, results or test output. Mark things NOT RUN / NOT MEASURED.
- Never weaken or delete tests to make them pass.
- Validate numerical changes against analytical or trusted reference solutions.
- Keep engineering calculations in `engine/`, out of the UI. Keep verification independent of the optimizer.
- Change in small steps and run the relevant tests after each; full regression and integration tests before saying it is done.
- Record decisions in `docs/DECISIONS.md`; update docs with the code.
- Report uncertainty and unverified engineering assumptions plainly.
- Scope is 2.5D prismatic parts. Do not widen to general 3D without the owner's approval.

## Never without the owner's permission
Push to or merge into `main`; deploy or expose publicly; change repository visibility; install paid
services or incur costs; start AI training; use customer CAD for training or send it anywhere;
delete data. Prefer existing dependencies and free local tools; check a licence before adding one.

## AI work (mandatory)
Before modifying AI code, read every `docs/AI_*.md` and understand `ml/` as it is. Then: keep
experiments reproducible; run the baselines; test unseen geometry families; validate through the
physics pipeline; reject invalid output; save configuration and results; update
`docs/AI_EXPERIMENT_LOG.md` and `docs/AI_MODEL_CARD.md`; report honestly whether AI helps; never
present an AI-generated design as structurally safe; never replace a validated algorithm with a
prediction without evidence.

## Skills
Project skills are in `.agents/skills/` (index: [docs/AGENT_SKILLS.md](docs/AGENT_SKILLS.md)).
