// Test-only diagnostics. Never print error strings, source, credentials,
// request bodies, provider identifiers or environment values.
const allowedCodes = new Set([
  "ABORT_ERR", "ERR_TLS_CERT_ALTNAME_INVALID", "CERT_HAS_EXPIRED",
  "CERT_NOT_YET_VALID", "DEPTH_ZERO_SELF_SIGNED_CERT", "SELF_SIGNED_CERT_IN_CHAIN",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "EAI_AGAIN", "ENOTFOUND",
  "ERR_SSL_WRONG_VERSION_NUMBER", "ENOENT", "EACCES",
]);
const allowedNames = new Set([
  "AbortError", "TimeoutError", "AssertionError", "CommandExitError",
  "NotFoundError", "AuthenticationError", "RateLimitError", "SandboxError",
  "InvalidArgumentError", "TypeError",
]);
export function fixtureFailure(error) {
  const code = allowedCodes.has(error?.code) ? error.code : undefined;
  const name = allowedNames.has(error?.name) ? error.name : "Error";
  const status = [error?.statusCode, error?.status, error?.response?.status]
    .find(value => Number.isInteger(value) && value >= 400 && value <= 599);
  const exitCode = error?.result?.exitCode;
  return {
    name, ...(code ? { code } : {}), ...(status ? { status } : {}),
    ...(Number.isInteger(exitCode) && exitCode >= 0 && exitCode <= 255 ? { exitCode } : {}),
  };
}

export function createFixtureTracer({ write = console.log, now = Date.now } = {}) {
  function report(stage, details = {}) {
    write("[console-fixture] " + stage + " " + JSON.stringify(details));
  }
  async function run(stage, action) {
    const start = now();
    report(stage + ":start");
    try {
      const result = await action();
      report(stage + ":ok", { elapsedMs: now() - start });
      return result;
    } catch (error) {
      report(stage + ":failed", { elapsedMs: now() - start, ...fixtureFailure(error) });
      throw error;
    }
  }
  return { report, run };
}
