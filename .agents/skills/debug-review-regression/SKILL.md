---
name: debug-review-regression
description: Diagnose a failure, review a diff, or guard against regressions.
---

# debug-review-regression

## When to use
A bug report, a failing run, or before finishing a task.

## Files
`data/app/runs/<id>/`, `runs.error`, worker console, `KNOWN_ISSUES.md`

## Concepts and conventions
Reproduce with `engine.pipeline.run` outside the server. Netgen meshes vary slightly between runs.

## Workflow
1. Reproduce with the smallest input
2. Find the root cause
3. Add a regression test
4. Review the diff against DEVELOPMENT_WORKFLOW.md checklist
5. Update KNOWN_ISSUES.md

## Avoid
Symptom patches; unrelated refactors; duplicated modules.

## Tests and acceptance
The new test fails without the fix and passes with it; full suite passes.

## Expected output
Root cause, fix, evidence.
