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

## Standalone Java console (development preparation)

The Run Code path uses an owner-bound generated Java artifact, the existing
admission quota and lease, and one isolated execution with learner-supplied stdin.
It does not use hidden test inputs, return a grading score, or write verified
activity. Only the console mode receives bounded compiler/program diagnostics;
automated test responses continue to omit raw output.

Do not enable this against ordinary AI-generated projects, local Docker, or a
public runtime. The new `docs/console-execution-admission.sql` is a preparation
migration to test in an isolated disposable database. It intentionally retains
both generated and console admission release gates and withholds the console
admission grant. The new server/worker `CONSOLE_EXECUTION_ENABLED` and browser
`VITE_CONSOLE_EXECUTION_ENABLED` flags must stay disabled until the end-to-end
owner-bound queue, provider isolation, budget, cleanup, and source/input retention
gates are explicitly approved. Java is the first supported server runtime; generated SQL and React
remain static-review-only. Do not add provider keys to VITE variables.

### Local console regression sequence

With the existing disposable `codlumi-queue-test` database and
`codlumi-java-runner:local` image running/available, apply the preparation
migration **only** to that database. Run `runner/console-admission-test.mjs` with
`CONSOLE_ADMISSION_LOCAL_TEST=1`, then
`runner/local-console-integration-test.mjs` with
`LOCAL_CONSOLE_INTEGRATION_TEST=1`.

The latter runs two allowlisted developer fixtures (successful execution and
compilation failure), round-trips actual result data through the PostgreSQL queue,
worker, authenticated transport serialization and local Java adapter. Its
temporary gate changes and grants are always rolled back. It does not start a
network listener or spend E2B credits. It is neither a TLS integration test nor
approval to execute hostile code in Docker.

## Local SQL query preview (no server execution)

The predefined employee-report SQL exercise can run the current report.sql in a
fresh browser Web Worker using bundled SQLite WASM. It loads only the original
schema and sample-data fixtures. It never connects to Supabase or sends the query
to any execution provider. This is not PostgreSQL, generated SQL execution,
a hidden test, or verified activity. The existing source review and Java release
gates are unchanged.

The preview accepts one SELECT/WITH statement, enables SQLite query-only mode,
limits SQLite heap allocation to 8 MiB, bounds result size (100 rows, 20 columns,
256 characters per cell and 64,000 aggregate characters), and terminates the worker
on cancellation, completion, component unmount or a 3-second query deadline.
Engine loading has a separate 15-second deadline. These are client-side practice
limits, not a production server sandbox or security guarantee. No credentials or
E2B quota are used. Run the unit and browser suites when updating the engine.

## Local React component preview (mock API only)

The built-in Frontend API Integration exercise can preview Users.jsx using React
hooks with controlled success and HTTP 503 responses. The renderer produces
before/after response element snapshots, not a full DOM or interactive application.
React test renderer is deprecated upstream; this pinned, limited practice adapter
is not a grading engine and should be replaced/reviewed before expanding support.
The preview uses no credentials, no paid provider and no live API or Supabase data.

The bundle is built as a single lazy-loaded classic worker. A trusted iframe with
only allow-scripts (no allow-same-origin) creates the worker from a Blob URL.
The iframe's CSP denies network connections, external scripts, forms, and other
resources; the blob worker inherits the policy. The application never evaluates
candidate source or injects candidate-controlled HTML, attributes, styles or
handlers. The iframe communicates with the host through a private message port.
Only the bundled React import and a mock GET /api/users are supplied; JSX is
transformed and evaluated in the worker, not on the server.

Source is limited to 16,000 characters and display snapshots to 100 nodes, depth 8,
and 300 characters per text node. The iframe and worker are disposed on completion,
stop, unmount, initialization timeout (15 seconds) or execution timeout (5 seconds).
These controls protect the practice workflow but are not an audited malicious-code
sandbox: client-side resource exhaustion remains possible. Keep this limited to
the curated exercise; do not count its output as verified activity. No server
runtime release gates are changed. Never execute candidate source using the Node
test harness (only trusted developer fixtures are tested there).

## Source-code ZIP export

All assessment workspaces can generate a ZIP in the learner's browser. It contains
a snapshot of the visible editor files (including edits) under project/ and a
separate CODLUMI-README.txt with the displayed task and safe local-use guidance.
No execution, dependency installation, API calls, authentication credentials,
hidden grading data, or verified completion is added by export. Existing project
README and configuration files are preserved. The project may not be runnable
without its appropriate runtime or dependencies; review code and scripts before
running or installing anything, and never execute practice SQL on production data.

The archive builder rejects traversal, absolute paths, unsafe Windows filenames,
conflicting case/Unicode names and file/directory collisions. It refuses projects
over 32 files, 256 KiB per file or 1 MiB total rather than silently omitting source.
It uses the already-locked JSZip version, explicitly declared as a dependency.
No public runtime release gates or grading permissions are changed.

## Local Monaco editor assets

The pinned Monaco editor package is prepared by Vite in
`public/codlumi-monaco/0.57.0/` and copied into the production output. The
generated directory is ignored by Git and ESLint. Both development and production
load Monaco's editor scripts, fonts and workers from the application origin,
without requiring jsDelivr. The assets add about 25 MiB to the deployment output,
but are loaded on demand when opening an assessment workspace. When upgrading
Monaco, update the npm pin, Vite preparation script and client loader path together.
Editor model paths are scoped to a mounted workspace to avoid reusing a model
from a previous session; persisted drafts remain scoped to the signed-in account.

### Private E2B console acceptance test

The same disposable database integration has a second explicit mode
`E2B_CONSOLE_INTEGRATION_TEST=1`. Do not set the local Docker test flag at
the same time. It starts an ephemeral, authenticated HTTPS listener bound
only to 127.0.0.1, trusts the provided local test certificate, and runs the
same two hardcoded developer fixtures in E2B. It does not enable generation,
execution or console flags in the application or grant cloud database access.
The adapter reserves at most two sessions per invocation from the existing
persistent budget before calling E2B. Set explicit total and daily budget
limits that include previous reservations; never reset the ledger or
automatically raise the limits. Use existing test TLS files, a dedicated Java
template, server-only E2B credentials and the disposable database at port
15432 with the console preparation migration already applied. The test
rolls back all database changes and closes the listener; confirm there are no
remaining provider sandboxes and check usage afterwards. A pass demonstrates
the local queue, real HTTPS and the provider adapter together for trusted
fixtures only. It is not approval to enable public code execution.

If a live fixture records `Execution unavailable`, do not automatically retry
or increase the sandbox budget. Run `LOCAL_CONSOLE_HTTPS_TEST=1` (with both
other fixture flags unset) against the same disposable local database and
trusted Docker image. It exercises the same HTTPS path without reserving E2B
sessions. The test now prints fixed-stage diagnostics and elapsed times,
allowlisted failure codes and HTTP status only; never share secrets, provider
exceptions, request bodies or submitted source. Recheck the persistent
reservation counts and sandbox cleanup before any further live tests.

For a narrowly bounded follow-up of a failed live test, set
`E2B_CONSOLE_FIXTURE_CASE=valid` or `invalid` together with the explicit
live test opt-in. This runs exactly one selected trusted fixture, restricts
the in-process adapter cap to one provider session, and still reserves from
the existing ledger. It does not raise the total or daily limits. A
single-fixture pass is not the same as a full two-fixture acceptance pass.
Unset the selector after running.

## Explicit private E2B deadline profile

The live fixture observed 16 seconds of provider startup, exceeding the
old 12-second runtime, 14-second client and 15-second observer limits.
The `e2b-development` profile permits 50 seconds inside the runtime,
55 for the transport, 57 for the observer, 60 for socket inactivity and
65 for one console worker job (the existing database lease is 180 seconds).
The private E2B development server and live fixture select that profile;
trusted host code must explicitly select the same profile when constructing
the transport, observer and worker. The standard profile and public release
gates are unchanged. A profile is a trusted code option, never taken from
browser or job data. Header/body receipt still has the original short limits.

The E2B adapter retains a 30-second sandbox lifetime, 5-second command
limits and a 3-second guest Java program limit. Provider requests have a
30-second timeout and control-plane retries are disabled; there is no
automatic budget increase. Cleanup remains mandatory and a failed
provisioning/cleanup attempt quarantines the adapter. A timed-out creation
can leave uncertainty until provider TTL/cleanup is independently checked;
the development deadline does not establish production isolation.

Run `node runner/runtime-deadline-test.mjs <test-key.pem> <test-cert.pem>`
to simulate 16.5-second provisioning over actual loopback HTTPS, including
worker result recording. The test uses a mock provider and mock queue,
does not access E2B, does not reserve credits and does not replace a live
provider integration test.

## Browser console contract regression

`npm run test:e2e:console` runs a separate loopback Vite server with fake
Supabase authentication and mocked generation/execution API responses on
desktop and mobile. It tests the verified generation path, console input
and submission, polling, stdout/compiler diagnostics, and separation from
grading. Static AI responses cannot claim verified identity in the UI,
even if they include a runtime and artifact ID. The authenticated server
still independently enforces owner-bound artifact admission. The test
does not run public execution, change cloud database permissions or make
provider requests; a real E2B fixture pass is separate evidence.
