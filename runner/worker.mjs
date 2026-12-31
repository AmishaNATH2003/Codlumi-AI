import { gradeGeneratedJava } from "./generatedGrader.mjs";
import { runGeneratedConsole } from "./generatedConsole.mjs";
import { validateExecutionResult } from "../server/executionResult.mjs";
import { runtimeDeadlines } from "./runtimeDeadlines.mjs";

const expectedIds = ["zeroRejected", "negativeRejected", "existingUser", "missingUser"];

// Trusted control plane only. The executor must provide independently observed
// outcomes from a hardened sandbox. No Docker-only production fallback.
export async function runOneJob({ queue, executor, enabled = false, generatedObserve, generatedEnabled = false, consoleEnabled = false, deadlineProfile = "standard" }) {
  if (enabled !== true) return { status: "disabled" };
  const limits = runtimeDeadlines(deadlineProfile);
  if (typeof executor !== "function") throw new Error("Trusted executor required");
  await queue.expire();
  const job = await queue.claim();
  if (!job) return { status: "idle" };
  let result;
  try {
    if (job.job_kind !== undefined && !["tests", "console"].includes(job.job_kind)) throw new Error("Invalid job kind");
    if (job.job_kind === "console") {
      if (!consoleEnabled || !generatedEnabled || job.artifact_id == null || job.assessment_id !== null || typeof generatedObserve !== "function") throw new Error("Console execution disabled");
      const manifest = await queue.readGeneratedManifest(job.id, job.lease_id);
      result = await runGeneratedConsole({files: job.files, manifest, stdin: job.stdin, observe: generatedObserve, signal: AbortSignal.timeout(limits.consoleJobMs)});
    } else if (job.artifact_id != null) {
      if (generatedEnabled !== true || job.assessment_id !== null || typeof generatedObserve !== "function") throw new Error("Generated execution disabled");
      const manifest = await queue.readGeneratedManifest(job.id, job.lease_id);
      result = await gradeGeneratedJava({files:job.files,manifest,observe:generatedObserve,signal:AbortSignal.timeout(120000)});
    } else {
    if (job.assessment_id !== 1 || !job.files || typeof job.files !== "object" || Array.isArray(job.files)) throw new Error("Invalid job");
    const names = Object.keys(job.files);
    if (!["UserService.java","UserController.java"].every(n => names.includes(n)) ||
        names.some(n => !["UserService.java","UserController.java","UserServiceTest.java"].includes(n) || typeof job.files[n] !== "string" || job.files[n].length > 12000)) throw new Error("Invalid source");
    // Candidate tests are not the grading oracle.
    const files = Object.fromEntries(["UserService.java","UserController.java"].map(n => [n,job.files[n]]));
    const output = await executor({ files, signal: AbortSignal.timeout(120000) });
    const score = validateExecutionResult(output, expectedIds);
    result = { ...score, tests: output.tests.map(({id,status}) => ({id,status})) };
    }
  } catch {
    result = { error: "Execution unavailable", testsExecuted: false };
  }
  const accepted = await queue.finish(job.id, job.lease_id, result);
  return { status: accepted === true ? "recorded" : "lease_lost" };
}
