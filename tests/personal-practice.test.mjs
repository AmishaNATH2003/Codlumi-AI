import { test } from "node:test";
import assert from "node:assert/strict";
import { personalPracticeActivity } from "../src/utils/personalPractice.js";
import { calculateStreaks } from "../src/utils/streaks.js";

const options = { now: new Date("2026-12-31T10:00:00Z"), timeZone: "Asia/Kolkata" };
const assessment = (id, date, extra = {}) => ({ assessment_id: id, status: "completed", review_type: "ai-static-review", completed_at: date, ...extra });
const interview = (id, date, extra = {}) => ({ id, questions_count: 5, review_type: "ai-interview-review", completion: "true", total_questions: "5", completed_at: date, ...extra });
const today = "2026-12-31T09:00:00Z";
const yesterday = "2026-12-30T09:00:00Z";

test("two saved reviews on the same day produce one active day and two contributions", () => {
  const rows = personalPracticeActivity([assessment("a", today), assessment("b", today)]);
  const streak = calculateStreaks(rows, options);
  assert.equal(streak.current, 1);
  assert.equal(streak.longest, 1);
  assert.equal(streak.activeDays, 1);
  assert.equal(streak.week.at(-1).count, 2);
});

test("completed coding and interview records combine across consecutive days", () => {
  const rows = personalPracticeActivity([assessment("a", yesterday)], [interview("a", today)]);
  const streak = calculateStreaks(rows, options);
  assert.equal(streak.current, 2);
  assert.equal(streak.activeDays, 2);
  assert.deepEqual(rows.map(row => row.kind), ["assessment", "interview"]);
});

test("only explicitly completed AI reviews and five-question interviews count", () => {
  const activity = personalPracticeActivity([
    assessment("a", today, { status: "attempted" }),
    assessment("b", today, { review_type: "source-pattern-check" }),
    assessment("c", today, { review_type: null }),
    assessment("d", "invalid"),
    assessment(null, today),
  ], [
    interview("a", today, { completion: "false" }),
    interview("b", today, { questions_count: 1, total_questions: "1" }),
    interview("c", today, { review_type: "other" }),
    interview("d", today, { total_questions: "4" }),
    interview("e", today, { questions_count: 4 }),
    interview("", today),
  ]);
  assert.deepEqual(activity, []);
});

test("the latest saved review for each project and attempt is counted once", () => {
  const activity = personalPracticeActivity(
    [assessment("a", today), assessment("a", yesterday)],
    [interview("a", today), interview("a", today)]
  );
  assert.equal(activity.length, 2);
  assert.equal(calculateStreaks(activity, options).activeDays, 1);
});

test("supports full cloud records as well as lightweight projected summaries", () => {
  const result = personalPracticeActivity(
    [{ assessment_id: 1, completed_at: yesterday, status: "completed", result: { evaluationType: "ai-static-review" } }],
    [{ id: "interview-1", questions_count: 5, completed_at: today, result: { evaluationType: "ai-interview-review", completed: true, totalQuestions: 5 } }]
  );
  assert.equal(result.length, 2);
  assert.equal(calculateStreaks(result, options).current, 2);
});

test("malformed or future records do not inflate streaks", () => {
  assert.deepEqual(personalPracticeActivity(null, "not an array"), []);
  const result = personalPracticeActivity([assessment("a", "2027-01-01T09:00:00Z"), null], [null]);
  assert.equal(calculateStreaks(result, options).current, 0);
});
