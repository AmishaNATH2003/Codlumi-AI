// Console protocol v1: each case launches a fresh process with bounded stdin.
// The trusted controller compares captured stdout and exit status externally.
// This module does not execute code or establish sandbox isolation.
export function validateJavaBehaviorManifest(input) {
  if (!input || input.protocol !== "console-v1" ||
      typeof input.entryClass !== "string" || !/^[A-Z][A-Za-z0-9_]{0,79}$/.test(input.entryClass) ||
      !Array.isArray(input.cases) || input.cases.length < 2 || input.cases.length > 8) {
    throw new Error("Invalid behavior manifest");
  }
  const ids = new Set();
  const cases = input.cases.map(item => {
    if (!item || typeof item.id !== "string" || !/^[a-z][A-Za-z0-9_]{0,63}$/.test(item.id) ||
        ids.has(item.id) || typeof item.stdin !== "string" || item.stdin.length > 4096 ||
        typeof item.expectedStdout !== "string" || item.expectedStdout.length > 4096) {
      throw new Error("Invalid behavior case");
    }
    ids.add(item.id);
    return { id: item.id, stdin: item.stdin, expectedStdout: item.expectedStdout };
  });
  return { protocol: "console-v1", entryClass: input.entryClass, cases };
}
export function compareJavaBehavior(caseSpec, observation) {
  if (!observation || typeof observation !== "object") throw new Error("Missing observation");
  if (observation.timedOut === true) return "timeout";
  if (observation.outputLimitExceeded === true || observation.exitCode !== 0) return "runtime_error";
  if (typeof observation.stdout !== "string" || observation.stdout.length > 8192) return "runtime_error";
  const normalize = value => value.replace(/\r\n/g, "\n");
  return normalize(observation.stdout) === normalize(caseSpec.expectedStdout) ? "passed" : "failed";
}
