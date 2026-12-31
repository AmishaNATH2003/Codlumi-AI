import test from "node:test";
import assert from "node:assert/strict";
import { getStaticReviewSummary } from "../src/utils/staticReview.js";
import { hasLabeledStarterDefect } from "../src/utils/assessmentValidation.js";

test("static review derives the same rounded average as submission", () => {
  const result = getStaticReviewSummary({correctness: 81, codeQuality: 75, requirements: 90, issues: ["Unresolved condition", ""], strengths: ["Readable"], improvements: ["Add validation"]});
  assert.equal(result.overall, 82);
  assert.deepEqual(result.metrics.map(metric => metric.score), [81,75,90]);
  assert.deepEqual(result.issues, ["Unresolved condition"]);
});

test("static review distinguishes a genuine zero score from missing data", () => {
  const result = getStaticReviewSummary({correctness: 0, codeQuality: null, requirements: 100, issues: [null, ""]});
  assert.equal(result.overall, null);
  assert.deepEqual(result.metrics.map(metric => metric.score), [0,null,100]);
  assert.deepEqual(result.issues, []);
});

test("starter guard detects labeled Java, SQL and React defect comments", () => {
  assert.equal(hasLabeledStarterDefect({"Cart.java":"// BUG 1: forgot to multiply\nprice += item.price;"}), true);
  assert.equal(hasLabeledStarterDefect({"queries.sql":"-- FIXME: missing join"}), true);
  assert.equal(hasLabeledStarterDefect({"App.jsx":"/* TODO: fix condition */"}), true);
  assert.equal(hasLabeledStarterDefect({"Cart.java":"// Apply tax to the order\nString label = \"// BUG 1: sample\";"}), false);
  assert.equal(hasLabeledStarterDefect(null), false);
});
