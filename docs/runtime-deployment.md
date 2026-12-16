# Runtime deployment acceptance gates

Status: NOT approved for public execution.

Windows Docker Desktop is a trusted-fixture development environment only.
Do not submit AI-generated or user-supplied programs to it.

## Production boundary

Use a dedicated Linux execution host with a hardened sandbox runtime (gVisor
or a separately reviewed microVM implementation). Keep database, AI credentials,
grading manifests and application services outside the execution host.
No public runtime listener. Authenticate the worker over verified TLS.
Do not expose Docker sockets, host directories or cloud metadata to candidates.
Never fall back to ordinary runc if the hardened runtime is unavailable.

## Acceptance evidence required

- Verify the selected runtime is actually used for every candidate container.
- Pin and review runtime and Java image versions.
- Bound source, stdin, stdout, stderr, disk, memory, CPU, process count and wall time.
- Enforce termination independently of client cancellation and verify cleanup.
- Fail closed on cleanup failure; quarantine the execution host until investigated.
- Verify network isolation, non-root identity and absence of secrets and host mounts.
- Keep grading oracle outside the candidate environment.
- Test concurrent admission, overload, malformed requests, disconnects and restart recovery.
- Run generated reference/starter verification and real submission grading end to end.
- Review operational monitoring, patching, retention and infrastructure costs.

## Release configuration

Keep EXECUTION_ENABLED, EXECUTION_WORKER_ENABLED, GENERATED_EXECUTION_ENABLED,
GENERATED_ASSESSMENTS_ENABLED, GENERATION_WORKER_ENABLED and corresponding VITE
flags disabled for public runtime features until their respective release gates
are satisfied. Do not grant withheld database permissions prematurely.

The existing runtimeService and runtimeHttps modules are transport components,
not a sandbox. Their cooperative abort signals do not prove process termination.
The local TLS integration uses a simulated backend and is not production evidence.
