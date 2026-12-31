import test from "node:test";
import assert from "node:assert/strict";
import { challenges } from "../src/data/challenges.js";
import { normalizeReactTree, validateReactPreview } from "../src/utils/reactPreview.js";
import { runReactPreview } from "../src/workers/reactPreviewRuntime.js";

// Only these trusted fixtures execute in Node; candidate source is browser-only.
const starter = challenges[3].files["Users.jsx"];
const fixed = starter
  .replace("const response = fetch", "const response = await fetch")
  .replace("const data = await response.json();", 'if (!response.ok) throw new Error("HTTP " + response.status);\n      const data = await response.json();')
  .replace("// BUG: loading remains true after success or failure.", "finally { setLoading(false); }");
function content(nodes) {
  return nodes.map(node => typeof node === "string" ? node : content(node.children)).join(" ");
}

test("broken React fixture remains stuck loading after the mock response", async () => {
  const result = await runReactPreview(starter, "success");
  assert.match(content(result.initial.nodes), /Loading users/);
  assert.match(content(result.settled.nodes), /Loading users/);
  assert.equal(result.requests, 1);
});
test("corrected React fixture renders loading and then the returned users", async () => {
  const result = await runReactPreview(fixed, "success");
  assert.match(content(result.initial.nodes), /Loading users/);
  assert.equal(content(result.settled.nodes), "Asha Neha Ravi");
});
test("corrected React fixture renders a mocked HTTP failure", async () => {
  const result = await runReactPreview(fixed, "http-error");
  assert.match(content(result.settled.nodes), /HTTP 503/);
});
test("invalid JSX and unsupported imports give useful errors", async () => {
  await assert.rejects(runReactPreview("export default function Broken(){ return <p> }", "success"));
  await assert.rejects(runReactPreview('import x from "unknown"; export default function Users(){ return <p>{x}</p> }', "success"), /Only React imports/);
});
test("output has no executable tags, HTML, links, event handlers, or styles", () => {
  const output = normalizeReactTree({ type: "script", props: { src: "https://example.invalid", onClick: "code", dangerouslySetInnerHTML: { __html: "<img>" } }, children: ["<script>text</script>", { type: "a", props: { href: "https://example.invalid" }, children: ["Link"] }] });
  assert.deepEqual(output.nodes, [{ tag: "div", children: ["<script>text</script>", { tag: "div", children: ["Link"] }] }]);
});
test("bounded source, scenario, snapshot nodes, depth, and cell text", () => {
  assert.throws(() => validateReactPreview("x".repeat(16001), "success"));
  assert.throws(() => validateReactPreview("export default 1", "unknown"));
  const wide = normalizeReactTree(Array(120).fill("x".repeat(350)));
  assert.equal(wide.truncated, true);
  assert.ok(wide.nodes.length <= 100);
  assert.equal(wide.nodes[0].length, 300);
  let deep = "end";
  for (let index = 0; index < 20; index++) deep = { type: "div", children: [deep] };
  assert.equal(normalizeReactTree(deep).truncated, true);
});
