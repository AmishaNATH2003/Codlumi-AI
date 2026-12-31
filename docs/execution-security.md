# Private execution service
Status: design requirements, not a deployed sandbox.

Keep the existing authenticated Vercel application. Use a dedicated runner host with a private network or authenticated outbound worker queue. Prefer an outbound worker queue when Vercel cannot reach a private network. Do not expose a public runner listener. The existing HTTPS adapter is provisional and must be replaced or connected through approved private connectivity before release.

## Mandatory boundaries
- Verify Supabase identity and email on every submission; enforce per-user and global quotas, concurrency and ownership.
- Keep provider credentials server-only, never VITE_ variables. Use narrowly scoped worker credentials, rotation and TLS.
- Separate worker control plane, grading oracle and candidate execution. Never mount hidden tests, secrets, Docker socket, host directories or database credentials into candidate environments.
- Use a fresh microVM or hardened sandbox runtime per job; non-root, no capabilities, no outbound network, read-only base image, bounded temporary storage, CPU, memory, processes, wall time and output. Ordinary Docker alone is not an adequate hostile-code boundary.
- Prebuild pinned dependencies; no candidate-controlled package installation or build scripts on the host.
- Use trusted server-owned manifests and externally observed test outcomes. Never trust candidate stdout as proof of passing. Keep expected values outside the candidate environment.
- Persist owner-bound job IDs and terminal results server-side; idempotent completion, no client-written verified scores.
- Return sanitized diagnostics, not hidden inputs, credentials or internal paths. Apply retention limits and avoid logging source by default.
- Fail closed when infrastructure is unavailable. Do not substitute AI scores for execution results.

## First assessment
Use real Spring dependencies and trusted User and UserRepository fixtures. Evaluate zero and negative IDs, existing IDs, unknown positive IDs and non-null behavior. Treat candidate test files as untrusted and never use them for grading. Validate compilation separately.

## Release gates
Verify isolation, network denial, resource exhaustion, cross-account access, replay, forged output, malformed jobs, provider outage, cleanup and score persistence. Keep execution disabled until these pass. No paid infrastructure is authorized by this document.
