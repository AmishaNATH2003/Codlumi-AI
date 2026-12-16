# Production release gates

Status: NOT approved for production execution. Local fixture and queue smoke tests passed; this document is an acceptance checklist, not evidence of completed work.

## Execution
- [ ] Hardened sandbox or microVM on a dedicated runner host; ordinary Docker alone is insufficient for hostile code.
- [ ] No public runner listener; outbound authenticated queue connection with verified TLS and dedicated credentials.
- [ ] No credentials, host mounts, Docker socket or grading oracle exposed to candidate code.
- [ ] Independently observed behavioral tests; candidate stdout and XML cannot establish correctness.
- [ ] Enforced wall-clock termination, memory, CPU, process, disk and output limits; cleanup after crashes.
- [ ] Pinned runtime/dependency images, vulnerability review and reproducible builds.
- [ ] Atomic per-user and global admission limits, bounded queue, lease expiry, replay and ownership tests.
- [ ] Audit effective database grants including PUBLIC; restrict worker operations and isolate credentials.
- [ ] Verify cross-account access, concurrent claims, malformed results, timeout, network denial and recovery.
- [ ] Keep execution disabled until all execution gates are verified.

## Application
- [ ] Server-authoritative assessment and interview records; no client-authoritative grades.
- [ ] Authentication, session handling, RLS and storage access reviewed and tested.
- [ ] AI global spending cap, per-plan quotas, abuse protection and safe errors.
- [ ] Responsive accessible UI; draft preservation and loading/error/empty states.
- [ ] Privacy review, retention and deletion workflows, legal terms matching actual practices.
- [ ] Automated lint, build, unit, integration and browser tests in CI.
- [ ] Monitoring, redacted logs, alerting, backups and tested restore/rollback.
- [ ] Separate staging and production environments; secrets never in source or browser.
- [ ] Before paid launch: verified payment webhooks, idempotent billing, entitlement enforcement and refund handling.

## Release process
Each gate requires reproducible evidence, a named owner and explicit review. Do not mark a gate complete from a mock test alone. Keep existing static AI review clearly labeled; do not present it as runtime verification. No paid infrastructure or production migration without owner approval. Preserve existing user workflows and merge only after review.
