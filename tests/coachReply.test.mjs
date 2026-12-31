import test from "node:test";
import assert from "node:assert/strict";
import { parseCoachReply } from "../src/utils/coachReply.js";

test("coach joins soft-wrapped prose into paragraphs", () => {
  assert.deepEqual(parseCoachReply("### Race condition\nMultiple\nworker threads can enqueue the task.\n\nCheck synchronization."), [
    { type: "heading", text: "Race condition" },
    { type: "paragraph", text: "Multiple worker threads can enqueue the task." },
    { type: "paragraph", text: "Check synchronization." },
  ]);
});

test("coach preserves lists, code whitespace, and literal HTML text", () => {
  const fence = "```";
  const text = ["1. First", "2. Second", "  continued", "", "- Hint", "", fence+"java", "  if (x) {", "    check();", "  }", fence, "", "<script>literal</script>"].join("\n");
  assert.deepEqual(parseCoachReply(text), [
    { type: "list", ordered: true, items: ["First", "Second continued"] },
    { type: "list", ordered: false, items: ["Hint"] },
    { type: "code", text: "  if (x) {\n    check();\n  }" },
    { type: "paragraph", text: "<script>literal</script>" },
  ]);
});

test("coach retains an unclosed code fence as literal code", () => {
  assert.deepEqual(parseCoachReply("```\n  code"), [{ type: "code", text: "  code" }]);
});
