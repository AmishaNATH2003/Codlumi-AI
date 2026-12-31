import { test } from "node:test";
import assert from "node:assert/strict";
import { buildInterviewContext, buildSavedInterviewContext } from "../src/utils/interviewContext.js";
import { setStorageUserId } from "../src/utils/userStorage.js";
import { MAX_QUESTIONS, isInterviewQuestion, isInterviewFeedback } from "../src/utils/interviewProtocol.js";

const assessment = { id: "project-1", title: "Debug project" };
const challenge = { description: "Fix the calculation.", instructions: ["Explain the fix."], files: { "App.java": "original", "Other.java": "unchanged" } };
const valid = { score: 80, feedback: "Good reasoning.", strengths: ["Clear explanation"], improvements: ["Discuss tests"], nextQuestion: "How would you test it?" };

test("interview question is nonblank and fits the next request", () => {
  assert.equal(isInterviewQuestion("What did you change?"), true);
  for (const item of [null, "", "   ", "x".repeat(1001), 42]) assert.equal(isInterviewQuestion(item), false);
});

test("all five question responses enforce the expected progression", () => {
  for (let number = 1; number < MAX_QUESTIONS; number++) {
    assert.equal(isInterviewFeedback(valid, number), true);
    for (const nextQuestion of [null, "", " ", "x".repeat(1001), 1, undefined]) {
      assert.equal(isInterviewFeedback({ ...valid, nextQuestion }, number), false);
    }
  }
  assert.equal(isInterviewFeedback({ ...valid, nextQuestion: null }, MAX_QUESTIONS), true);
  assert.equal(isInterviewFeedback(valid, MAX_QUESTIONS + 1), false);
});

test("feedback rejects invalid scores, lists and empty comments", () => {
  for (const patch of [{ score: 101 }, { score: 0.5 }, { score: -1 }, { feedback: " " }, { improvements: [null] }, { strengths: "good" }]) {
    assert.equal(isInterviewFeedback({ ...valid, ...patch }, 1), false);
  }
});

test("saved assignment prefers the submitted solution and excludes unknown files", () => {
  const context = buildInterviewContext({ assessment, challenge, result: { completed: true, submittedFiles: { "App.java": "solution", "secret.txt": "not part of project" } }, draft: { "App.java": "new draft" } });
  assert.equal(context.source, "submitted");
  assert.match(context.codeSummary, /solution/);
  assert.match(context.codeSummary, /unchanged/);
  assert.doesNotMatch(context.codeSummary, /new draft|secret.txt/);
  assert.equal(context.id, assessment.id);
});

test("live editor overrides saved code when starting directly from the workspace", () => {
  const context = buildInterviewContext({ assessment, challenge, result: { completed: true, submittedFiles: { "App.java": "solution" } }, liveFiles: { "App.java": "live", "unknown": "secret" } });
  assert.equal(context.source, "live");
  assert.match(context.codeSummary, /live/);
  assert.doesNotMatch(context.codeSummary, /secret|solution/);
});

test("account-scoped drafts never fall back to the legacy shared storage", () => {
  const previous = globalThis.localStorage;
  const values = new Map([
    ["devarena-draft-project-1", JSON.stringify({ "App.java": "legacy secret" })],
    ["devarena:v2:alice:draft:project-1", JSON.stringify({ "App.java": "alice code" })],
    ["devarena:v2:bob:draft:project-1", JSON.stringify({ "App.java": "bob code" })],
  ]);
  globalThis.localStorage = { getItem: key => values.get(key) ?? null };
  try {
    setStorageUserId("alice");
    assert.match(buildSavedInterviewContext(assessment, challenge).codeSummary, /alice code/);
    setStorageUserId("bob");
    const bob = buildSavedInterviewContext(assessment, challenge);
    assert.match(bob.codeSummary, /bob code/);
    assert.doesNotMatch(bob.codeSummary, /alice code|legacy secret/);
    setStorageUserId("charlie");
    assert.equal(buildSavedInterviewContext(assessment, challenge).source, "original");
    setStorageUserId(null);
    assert.equal(buildSavedInterviewContext(assessment, challenge).source, "original");
  } finally {
    setStorageUserId(null);
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});

test("past generated submissions can be selected without the original challenge", () => {
  const result = { completed: true, submittedFiles: { "Query.sql": "SELECT 1" }, interviewDescription: "Review this SQL query." };
  const context = buildInterviewContext({ assessment, result });
  assert.equal(context.source, "submitted");
  assert.match(context.description, /SQL query/);
  assert.match(context.codeSummary, /SELECT 1/);
});

test("context respects API size bounds and returns null without a project", () => {
  const context = buildInterviewContext({ assessment: { ...assessment, title: "t".repeat(300) }, challenge: { description: "d".repeat(5000), files: { "App.java": "c".repeat(12000) } } });
  assert.equal(context.title.length, 200);
  assert.equal(context.description.length, 4000);
  assert.equal(context.codeSummary.length, 10000);
  assert.equal(buildInterviewContext({ assessment }), null);
});
