import { validateGeneratedJavaArtifact } from "./generatedJavaContract.mjs";
import { validateJavaBehaviorManifest } from "./javaBehaviorContract.mjs";
import { verifyGeneratedJava } from "./verifyGeneratedJava.mjs";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Internal service only: userId must come from verified server authentication.
// The observer and repository must be trusted server-side dependencies.
export function createGeneratedPublication({ repository, observe }) {
  if (typeof repository?.insert !== "function" || typeof observe !== "function") {
    throw new Error("Trusted publication dependencies required");
  }
  return async function publish({ userId, artifact, manifest, metadata = null }) {
    if (typeof userId !== "string" || !uuid.test(userId)) throw new Error("Invalid owner");
    const project = validateGeneratedJavaArtifact(artifact);
    const behavior = validateJavaBehaviorManifest(manifest);
    const verification = await verifyGeneratedJava({ artifact: project, manifest: behavior, observe });
    const id = await repository.insert({ userId, version: 1, artifact: project, manifest: behavior, verification, metadata });
    if (typeof id !== "string" || !uuid.test(id)) throw new Error("Invalid publication ID");
    return { id, runtime: project.runtime, files: { ...project.starterFiles }, startingFile: behavior.entryClass + ".java",
      tests: project.tests.map(({id, description}) => ({id, description})) };
  };
}
