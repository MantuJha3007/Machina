# Deployment plan (future; nothing is deployed and nothing may be without approval)

Today: local only. Do not expose port 8000 to a network.

1. **Packaging**: pinned container for API + worker with a native `ccx` (`LWD_CCX`); CI running the
   full suite; licence review.
2. **Single-tenant pilot** on the customer's own machine or private network: authentication, TLS via
   a reverse proxy, allowed-host configuration, deletion and retention, backups, job time limits,
   isolated STEP parsing.
3. **Multi-user service** (only if demanded): PostgreSQL with migrations, object storage, a job
   queue with several workers, per-tenant isolation, audit log, monitoring, legal terms and
   liability statement.

Prerequisites before any paying use: external engineering validation (T-11) and professional review
of liability and licences. Costs and providers are undecided and need the owner's approval.
