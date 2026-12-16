// Internal artifact contract, not an authorization or sandbox boundary.
// Reference sources and test manifests must never be returned to candidates.
const filename = /^[A-Z][A-Za-z0-9_]{0,79}\.java$/;
const testId = /^[a-z][A-Za-z0-9_]{0,63}$/;
function validSources(files) {
  if (!files || typeof files !== "object" || Array.isArray(files)) return false;
  const entries = Object.entries(files);
  return entries.length >= 2 && entries.length <= 3 &&
    entries.every(([name, source]) => filename.test(name) &&
      typeof source === "string" && source.trim().length > 0 && source.length <= 12000);
}
export function validateGeneratedJavaArtifact(artifact) {
  if (!artifact || artifact.version !== 1 || artifact.runtime !== "java21") throw new Error("Unsupported runtime artifact");
  const { starterFiles, referenceFiles, tests } = artifact;
  if (!validSources(starterFiles) || !validSources(referenceFiles)) throw new Error("Invalid Java sources");
  const names = Object.keys(starterFiles);
  if (Object.keys(referenceFiles).length !== names.length ||
      names.some(name => !Object.hasOwn(referenceFiles, name))) throw new Error("Reference file mismatch");
  if (names.every(name => starterFiles[name] === referenceFiles[name])) throw new Error("No starter defect");
  if (!Array.isArray(tests) || tests.length < 2 || tests.length > 8) throw new Error("Invalid test manifest");
  const ids = new Set();
  for (const test of tests) {
    if (!test || typeof test.id !== "string" || !testId.test(test.id) || ids.has(test.id) ||
        typeof test.description !== "string" || !test.description.trim() || test.description.length > 240) throw new Error("Invalid test descriptor");
    ids.add(test.id);
  }
  return { version: 1, runtime: "java21", starterFiles: { ...starterFiles }, referenceFiles: { ...referenceFiles },
    tests: tests.map(({id, description}) => ({id, description})) };
}
