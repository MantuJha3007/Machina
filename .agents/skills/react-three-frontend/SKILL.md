---
name: react-three-frontend
description: Change the React interface or the three.js viewer.
---

# react-three-frontend

## When to use
UI work (T-01, T-02, T-19).

## Files
`web/src/*`, `web/test/integration.mjs`, `tests/test_ui.py`

## Concepts and conventions
No engineering calculations in the UI; label values by solver; polling every 0.8 s; `api.js` is the only fetch layer.

## Workflow
1. `npm run dev --prefix web` with API and worker running
2. Change component
3. `npm run build --prefix web`
4. Run browser test with `LWD_SHOTS=docs/screenshots` and look at the images

## Avoid
Inventing or rounding away values; hiding failed checks; new UI libraries without need; forgetting to rebuild `web/dist`.

## Tests and acceptance
`tests/test_ui.py` passes with no page errors; narrow window has no horizontal scroll.

## Expected output
Working screen plus screenshot.
