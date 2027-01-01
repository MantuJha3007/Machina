# Security and privacy

## Current state
- Local single-user tool. No login, no encryption at rest, no audit log.
- Bound to 127.0.0.1 in `run_app.py`; Host header allow-list against DNS rebinding.
- Uploads: 20 MB cap, random file name, STEP header check, parsed by Open CASCADE **in the API and
  worker processes** (no sandbox, no time or memory limit).
- CalculiX runs in a container with `--network none` and no mounted folders.
- Nothing is sent to external services by the application.

## Customer CAD
- Uploaded STEP files stay in `data/app/geometry/`; results in `data/app/runs/`. Both are ignored
  by git. There is **no retention limit or delete function**; delete `data/app` to remove all.
- Never commit customer files, attach them to issues, send them to an external model or service,
  or use them (or results derived from them) for training without explicit written permission.
- PDF reports contain geometry images and inputs; treat them as confidential.

## Before any network deployment (not done)
Authentication and per-user authorisation; TLS; upload parsing in an isolated process with limits;
rate and job limits; deletion and retention; dependency vulnerability scanning; backup; a legal
review of licences. See [DEPLOYMENT_PLAN.md](DEPLOYMENT_PLAN.md).
