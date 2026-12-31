import test from "node:test";
import assert from "node:assert/strict";
import { verifyGeneratedJava } from "../server/verifyGeneratedJava.mjs";
import { compareJavaBehavior, validateJavaBehaviorManifest } from "../server/javaBehaviorContract.mjs";

function fixture() {
  return {
    artifact: {version:1,runtime:"java21",
      starterFiles: {"Main.java":"broken","Cart.java":"cart"},
      referenceFiles: {"Main.java":"fixed","Cart.java":"cart"},
      tests:[{id:"empty",description:"Empty cart"},{id:"total",description:"Cart total"}]},
    manifest:{protocol:"console-v1",entryClass:"Main",cases:[
      {id:"empty",stdin:"0",expectedStdout:"0\n"},
      {id:"total",stdin:"2",expectedStdout:"2\n"}]},
    observe: async ({files,stdin})=>({exitCode:0,stdout:(files["Main.java"]==="broken"?"0":stdin)+"\n"})
  };
}
test("accepts reference passing and starter defect detected",async()=>{
  const result=await verifyGeneratedJava(fixture());
  assert.deepEqual(result.reference.map(t=>t.status),["passed","passed"]);
  assert.deepEqual(result.starter.map(t=>t.status),["passed","failed"]);
});
test("observer receives no expected outputs",async()=>{
  const f=fixture(); const observe=f.observe;
  f.observe=async args=>{
    assert.deepEqual(Object.keys(args).sort(),["entryClass","files","signal","stdin"]);
    assert.ok(args.signal instanceof AbortSignal);
    return observe(args);
  };
  await verifyGeneratedJava(f);
});
for(const [name,mutate,pattern] of [
  ["bad reference",f=>{f.observe=async()=>({exitCode:0,stdout:"wrong"});},/Reference failed/],
  ["ineffective tests",f=>{f.observe=async({stdin})=>({exitCode:0,stdout:stdin+"\n"});},/do not detect/],
  ["missing entry",f=>{f.manifest.entryClass="Other";},/Missing entry/],
  ["manifest mismatch",f=>{f.manifest.cases[0].id="other";},/Manifest mismatch/],
  ["missing observer",f=>{delete f.observe;},/Trusted observer/],
  ["broken starter crashes",f=>{f.observe=async({files,stdin})=>({exitCode:files["Main.java"]==="broken"?1:0,stdout:stdin+"\n"});},/Starter must run/]
]) test("rejects "+name,async()=>{const f=fixture();mutate(f);await assert.rejects(verifyGeneratedJava(f),pattern);});
test("rejects duplicate cases",()=>{const f=fixture();f.manifest.cases[1].id="empty";assert.throws(()=>validateJavaBehaviorManifest(f.manifest));});
test("rejects oversized input",()=>{const f=fixture();f.manifest.cases[0].stdin="x".repeat(4097);assert.throws(()=>validateJavaBehaviorManifest(f.manifest));});
test("compares exact output with CRLF normalization",()=>{
  const c={expectedStdout:"2\n"};
  assert.equal(compareJavaBehavior(c,{exitCode:0,stdout:"2\r\n"}),"passed");
  assert.equal(compareJavaBehavior(c,{exitCode:0,stdout:"2"}),"failed");
  assert.equal(compareJavaBehavior(c,{timedOut:true}),"timeout");
  assert.equal(compareJavaBehavior(c,{exitCode:1,stdout:"2\n"}),"runtime_error");
  assert.equal(compareJavaBehavior(c,{exitCode:0,outputLimitExceeded:true,stdout:"2\n"}),"runtime_error");
});
