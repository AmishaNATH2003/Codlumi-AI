import { test } from "node:test";
import assert from "node:assert/strict";
import { issueCompletionProof, verifyCompletionProof } from "../server/completionProof.mjs";

const secret = "test-only-secret-with-at-least-32-bytes";
const now = 1700000000000;
test("signed result is bound to account and kind", () => {
  const token = issueCompletionProof("user-a", "assessment", { score: 75 }, secret, now);
  assert.equal(verifyCompletionProof(token, "user-a", "assessment", secret, now).result.score, 75);
  assert.equal(verifyCompletionProof(token, "user-b", "assessment", secret, now), null);
  assert.equal(verifyCompletionProof(token, "user-a", "interview", secret, now), null);
  assert.equal(verifyCompletionProof(token, "user-a", "assessment", secret, now + 3600000), null);
});
test("modified payload and signature are rejected", () => {
  const token = issueCompletionProof("user-a", "assessment", { score: 75 }, secret, now);
  const [payload, mac] = token.split(".");
  const altered = (payload[0] === "A" ? "B" : "A") + payload.slice(1);
  assert.equal(verifyCompletionProof(altered + "." + mac, "user-a", "assessment", secret, now), null);
  assert.equal(verifyCompletionProof(payload + ".AAAA", "user-a", "assessment", secret, now), null);
  assert.throws(() => issueCompletionProof("user-a", "assessment", {}, "short", now));
});
