# Failure analysis

Categories: invalid geometry; poor convergence; disconnected topology; excessive stress; excessive
displacement; reconstruction failure; manufacturing violation; poor generalization; code or
environment error.

Severity: **S1** unsafe or invalid output could pass as good; **S2** wrong or failed result, caught;
**S3** slower or worse than baseline; **S4** cosmetic.

## Record template
```
### FAIL-NNN
Experiment ID:            Model version:           Dataset version:
Geometry family:          Input configuration (family, seed, or setup JSON):
Expected result:          Actual result:
Category:                 Severity:
Root cause:               Corrective action:
Retest result:            NOT RUN
```

## Records
No AI experiment has been executed, so there are no AI failure records. (Non-AI defects are in
[../KNOWN_ISSUES.md](../KNOWN_ISSUES.md).)
