import test from "node:test";
import assert from "node:assert/strict";
import { personalReviewAnalytics, recordedScore } from "../src/utils/personalReviews.js";

test("personal AI review analytics exclude source checks and unsubmitted data", () => {
  const records = [
    { assessment_id: "ai-1", title: "Cart", status: "completed", score: "97.00", review_type: "ai-static-review", completed_at: "2026-12-31T09:00:00Z" },
    { assessment_id: "2", status: "completed", score: 20, review_type: "source-pattern-check" },
    { assessment_id: "ai-2", status: "attempted", score: 100, review_type: "ai-static-review" },
    { assessment_id: "3", status: "completed", score: 90 },
  ];
  const result = personalReviewAnalytics(records);
  assert.equal(result.total, 1);
  assert.equal(result.average, 97);
  assert.equal(result.latest.title, "Cart");
});

test("personal reviews use latest per assignment and do not count missing scores as zero", () => {
  const records = [
    { assessmentId: 1, completed: true, evaluationType: "ai-static-review", score: 20, completedAt: "2026-12-20" },
    { assessmentId: "1", completed: true, evaluationType: "ai-static-review", score: 80, completedAt: "2026-12-21" },
    { assessmentId: 2, completed: true, evaluationType: "ai-static-review", score: null, completedAt: "2026-12-22" },
    { assessmentId: 3, completed: true, evaluationType: "ai-static-review", score: 0, completedAt: "2026-12-22" },
  ];
  const result = personalReviewAnalytics(records);
  assert.equal(result.total, 3);
  assert.equal(result.scored.length, 2);
  assert.equal(result.average, 40);
  assert.equal(recordedScore(null), null);
  assert.equal(recordedScore(""), null);
  assert.equal(recordedScore(0), 0);
  assert.equal(recordedScore(150), null);
});
