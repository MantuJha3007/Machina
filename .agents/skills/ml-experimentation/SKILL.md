---
name: ml-experimentation
description: Work on the warm-start data, model, training or evaluation in ml/.
---

# ml-experimentation

## When to use
Any change under `ml/` (T-13 to T-16). Read all docs/AI_*.md first.

## Files
`ml/*`, `docs/AI_*.md`, `worker/main.py`

## Concepts and conventions
AI proposes design variables only; unseen families l_bracket and link; compare cold, short control, nearest neighbour, U-Net; no model exists.

## Workflow
1. Ask the owner before any training run
2. Record commit, versions, seeds
3. Smoke test in a temporary folder
4. Evaluate, write report, update log and model card, decide

## Avoid
Claiming improvement from one example; leaking unseen families into training; customer data; committing datasets or checkpoints.

## Tests and acceptance
Criteria in AI_ACCEPTANCE_CRITERIA.md; unavailable values written NOT MEASURED.

## Expected output
Report with ACCEPT, REJECT or NEEDS MORE TESTING.
