// Provider adapter boundary. Never accept these results directly from a browser.
export function validateExecutionResult(result, expectedIds) {
  if (!Array.isArray(expectedIds) || !expectedIds.length || new Set(expectedIds).size !== expectedIds.length) throw new Error("Invalid test manifest");
  if (!result || !Array.isArray(result.tests) || result.tests.length !== expectedIds.length) throw new Error("Incomplete execution result");
  const remaining = new Set(expectedIds);
  let passed = 0;
  for (const test of result.tests) {
    if (!test || !remaining.delete(test.id) || !["passed","failed","compile_error","runtime_error","timeout"].includes(test.status)) throw new Error("Invalid execution result");
    if (test.status === "passed") passed++;
  }
  return { passed, total: expectedIds.length, correctness: Math.round(100 * passed / expectedIds.length), testsExecuted: result.tests.every(t => t.status === "passed" || t.status === "failed") };
}
