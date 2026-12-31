import { validateJavaBehaviorManifest, compareJavaBehavior } from "../server/javaBehaviorContract.mjs";
import { validateExecutionResult } from "../server/executionResult.mjs";

export async function gradeGeneratedJava({files, manifest, observe, signal}) {
  const behavior = validateJavaBehaviorManifest(manifest);
  if (typeof observe !== "function" || !files || typeof files !== "object" || Array.isArray(files)) throw new Error("Invalid grading request");
  const names = Object.keys(files);
  if (names.length < 2 || names.length > 3 || !Object.hasOwn(files, behavior.entryClass+".java") ||
      names.some(name => !/^[A-Z][A-Za-z0-9_]{0,79}\.java$/.test(name) || typeof files[name] !== "string" || files[name].length > 12000)) throw new Error("Invalid grading files");
  const tests = [];
  for (const spec of behavior.cases) {
    signal?.throwIfAborted();
    const deadline = AbortSignal.timeout(15000);
    const observation = await observe({files:{...files},entryClass:behavior.entryClass,stdin:spec.stdin,signal:signal ? AbortSignal.any([signal,deadline]) : deadline});
    signal?.throwIfAborted();
    const status = observation?.compileError === true ? "compile_error" : compareJavaBehavior(spec,observation);
    tests.push({id:spec.id,status});
  }
  return {...validateExecutionResult({tests},behavior.cases.map(c=>c.id)),tests};
}
