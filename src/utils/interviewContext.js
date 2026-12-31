import { readUserStorage } from "./userStorage.js";

function isFileMap(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validFiles(value) {
  return isFileMap(value)
    ? Object.fromEntries(Object.entries(value).filter(([, code]) => typeof code === "string"))
    : {};
}

export function buildInterviewContext({ assessment, challenge, result, draft, liveFiles }) {
  if (!assessment?.id || typeof assessment.title !== "string") return null;

  const submitted = validFiles(result?.completed ? result.submittedFiles : null);
  const originals = validFiles(challenge?.files);
  const base = Object.keys(originals).length ? originals : submitted;
  if (!Object.keys(base).length) return null;

  const hasSubmission = Object.keys(submitted).some(name => Object.hasOwn(base, name));
  const hasDraft = isFileMap(draft) && Object.keys(base).some(name => typeof draft[name] === "string");
  const source = isFileMap(liveFiles) ? "live" : hasSubmission ? "submitted" : hasDraft ? "draft" : "original";
  const overrides = validFiles(source === "live" ? liveFiles : source === "submitted" ? submitted : source === "draft" ? draft : null);
  const files = Object.fromEntries(Object.entries(base).map(([name, code]) => [
    name, Object.hasOwn(overrides, name) ? overrides[name] : code,
  ]));
  const description = [
    challenge?.description || assessment.description || result?.interviewDescription || "Discuss the submitted project implementation.",
    ...(Array.isArray(challenge?.instructions) ? challenge.instructions.filter(item => typeof item === "string") : []),
  ].join("\n").slice(0, 4000);

  return {
    id: assessment.id,
    mode: "assignment",
    title: assessment.title.slice(0, 200),
    description,
    codeSummary: Object.entries(files).map(([name, code]) => `File: ${name}\n${code}`).join("\n\n").slice(0, 10000),
    source,
  };
}

// Never read legacy, unscoped browser storage.
export function buildSavedInterviewContext(assessment, challenge, result) {
  if (!assessment?.id) return null;
  return buildInterviewContext({
    assessment, challenge, result,
    draft: readUserStorage(`draft:${assessment.id}`, null),
  });
}
