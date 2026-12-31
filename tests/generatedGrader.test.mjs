import test from "node:test";
import assert from "node:assert/strict";
import {gradeGeneratedJava} from "../runner/generatedGrader.mjs";
const files={"Main.java":"source","Cart.java":"source"};
const manifest={protocol:"console-v1",entryClass:"Main",cases:[{id:"first",stdin:"1",expectedStdout:"SECRET1"},{id:"second",stdin:"2",expectedStdout:"SECRET2"}]};
test("grades externally without exposing oracle or raw output",async()=>{
 const result=await gradeGeneratedJava({files,manifest,observe:async request=>{
  assert.deepEqual(Object.keys(request).sort(),["entryClass","files","signal","stdin"]);
  return {exitCode:0,stdout:request.stdin==="1"?"SECRET1":"wrong"};
 }});
 assert.deepEqual(result,{passed:1,total:2,correctness:50,testsExecuted:true,tests:[{id:"first",status:"passed"},{id:"second",status:"failed"}]});
});
test("classifies compile failures and timeouts",async()=>{
 const result=await gradeGeneratedJava({files,manifest,observe:async r=>r.stdin==="1"?{compileError:true}:{timedOut:true}});
 assert.equal(result.testsExecuted,false);
 assert.deepEqual(result.tests.map(t=>t.status),["compile_error","timeout"]);
});
test("rejects invalid filenames before observation",async()=>{
 await assert.rejects(gradeGeneratedJava({files:{...files,"../Bad.java":"bad"},manifest,observe:async()=>assert.fail()}));
});
test("aborted grading never starts observation",async()=>{
 await assert.rejects(gradeGeneratedJava({files,manifest,signal:AbortSignal.abort(),observe:async()=>assert.fail()}));
});
