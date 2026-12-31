import { validateJavaBehaviorManifest } from "../server/javaBehaviorContract.mjs";

// Render only bounded guest output. Never return provider exceptions or grading inputs.
function cleanOutput(value) {
  if (typeof value !== "string" || Buffer.byteLength(value, "utf8") > 8192) throw new Error("Invalid console output");
  // Preserve tabs and newlines; discard control characters and terminal escapes.
  return Array.from(value, c => {
    const n = c.codePointAt(0);
    return n === 9 || n === 10 || n === 13 || (n >= 32 && !(n >= 127 && n <= 159)) ? c : "";
  }).join("");
}

export async function runGeneratedConsole({files, manifest, stdin, observe, signal}) {
  const {entryClass} = validateJavaBehaviorManifest(manifest);
  if (typeof observe !== "function" || !files || typeof files !== "object" || Array.isArray(files) ||
      typeof stdin !== "string" || stdin.length > 4096) throw new Error("Invalid console request");
  const names = Object.keys(files);
  if (names.length < 2 || names.length > 3 || !Object.hasOwn(files, entryClass + ".java") ||
      names.some(name => !/^[A-Z][A-Za-z0-9_]{0,79}\.java$/.test(name) || typeof files[name] !== "string" || files[name].length > 12000)) throw new Error("Invalid console files");
  signal?.throwIfAborted();
  const result = await observe({files: {...files}, entryClass, stdin, includeDiagnostics: true, signal});
  signal?.throwIfAborted();
  if (!result || !Number.isInteger(result.exitCode) ||
      ["timedOut", "compileError", "outputLimitExceeded"].some(key => typeof result[key] !== "boolean")) throw new Error("Invalid console observation");
  const stdout = cleanOutput(result.stdout);
  const stderr = cleanOutput(result.stderr);
  const outcome = result.timedOut ? "timeout" : result.compileError ? "compile_error" :
    result.outputLimitExceeded ? "output_limit" : result.exitCode !== 0 ? "runtime_error" : "exited";
  return {kind: "console", outcome, stdout, stderr, exitCode: result.exitCode, outputLimitExceeded: result.outputLimitExceeded, testsExecuted: false};
}
