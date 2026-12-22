import { validateGeneratedJavaArtifact } from "./generatedJavaContract.mjs";
import { validateJavaBehaviorManifest, compareJavaBehavior } from "./javaBehaviorContract.mjs";

// The injected observer MUST be a trusted, isolated execution controller.
// No default local process execution is provided.
export async function verifyGeneratedJava({ artifact, manifest, observe }) {
  if (typeof observe !== "function") throw new Error("Trusted observer required");
  const project = validateGeneratedJavaArtifact(artifact);
  const behavior = validateJavaBehaviorManifest(manifest);
  if (!Object.hasOwn(project.starterFiles, behavior.entryClass + ".java")) throw new Error("Missing entry class");
  const ids = new Set(project.tests.map(test => test.id));
  if (behavior.cases.length !== ids.size || behavior.cases.some(test => !ids.has(test.id))) throw new Error("Manifest mismatch");
  const outcomes = { reference: [], starter: [] };
  for (const [variant, files] of [["reference", project.referenceFiles], ["starter", project.starterFiles]]) {
    for (const test of behavior.cases) {
      // Never send expected output to the candidate process.
      const observation = await observe({ files: { ...files }, entryClass: behavior.entryClass,
        stdin: test.stdin, signal: AbortSignal.timeout(15000) });
      outcomes[variant].push({ id: test.id, status: compareJavaBehavior(test, observation) });
    }
  }
  if (outcomes.reference.some(test => test.status !== "passed")) throw new Error("Reference failed verification");
  if (outcomes.starter.some(test => !["passed", "failed"].includes(test.status))) throw new Error("Starter must run successfully");
  if (!outcomes.starter.some(test => test.status === "failed")) throw new Error("Tests do not detect starter defect");
  return outcomes;
}
