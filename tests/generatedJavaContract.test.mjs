import test from "node:test";
import assert from "node:assert/strict";
import { validateGeneratedJavaArtifact } from "../server/generatedJavaContract.mjs";

function fixture() {
  return { version: 1, runtime: "java21",
    starterFiles: { "Cart.java": "class Cart { int total(){return 0;} }", "Item.java": "class Item {}" },
    referenceFiles: { "Cart.java": "class Cart { int total(){return 1;} }", "Item.java": "class Item {}" },
    tests: [{id:"emptyCart",description:"Check empty cart"},{id:"itemTotal",description:"Check item total"}] };
}

test("accepts bounded artifact and strips extra fields", () => {
  const input = fixture();
  input.tests[0].secret = "ignored";
  const output = validateGeneratedJavaArtifact(input);
  assert.equal(output.runtime,"java21");
  assert.equal(output.tests.length,2);
  assert.equal(Object.hasOwn(output.tests[0],"secret"),false);
  assert.notEqual(output.starterFiles,input.starterFiles);
});
for (const [name, mutate] of [
  ["unsupported runtime", a => {a.runtime="python";}],
  ["path traversal", a => {a.starterFiles["../Bad.java"]="class Bad {}";}],
  ["oversized source", a => {a.starterFiles["Cart.java"]="x".repeat(12001);}],
  ["reference mismatch", a => {delete a.referenceFiles["Item.java"]; a.referenceFiles["Other.java"]="class Other {}";}],
  ["identical reference", a => {a.referenceFiles={...a.starterFiles};}],
  ["duplicate test IDs", a => {a.tests[1].id=a.tests[0].id;}],
  ["empty test description", a => {a.tests[0].description=" ";}],
  ["missing tests", a => {a.tests=[];}],
]) test("rejects "+name, () => {
  const input=fixture(); mutate(input);
  assert.throws(()=>validateGeneratedJavaArtifact(input));
});
