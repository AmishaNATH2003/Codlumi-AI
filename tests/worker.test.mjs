import test from "node:test";
import assert from "node:assert/strict";
import { runOneJob } from "../runner/worker.mjs";

const ids = ["zeroRejected","negativeRejected","existingUser","missingUser"];
function setup(overrides = {}) {
  const calls = [];
  const job = {id:"job",lease_id:"lease",assessment_id:1,files:{"UserService.java":"service","UserController.java":"controller","UserServiceTest.java":"candidate test"},...overrides};
  const queue = {
    expire: async () => calls.push("expire"),
    claim: async () => job,
    finish: async (...args) => { calls.push(args); return true; }
  };
  return {queue,calls};
}
const output = {tests:ids.map(id=>({id,status:"passed"})),correctness:0};
test("disabled worker never touches queue",async()=>{
  assert.deepEqual(await runOneJob({}),{status:"disabled"});
});
test("idle queue",async()=>{
  const {queue}=setup();
  queue.claim=async()=>null;
  assert.deepEqual(await runOneJob({queue,executor:async()=>assert.fail(),enabled:true}),{status:"idle"});
});
test("score is recomputed and candidate tests excluded",async()=>{
  const {queue,calls}=setup();
  const result=await runOneJob({queue,enabled:true,executor:async({files,signal})=>{
    assert.deepEqual(Object.keys(files),["UserService.java","UserController.java"]);
    assert.equal(signal.aborted,false);
    return output;
  }});
  assert.equal(result.status,"recorded");
  assert.deepEqual(calls[1].slice(0,2),["job","lease"]);
  assert.equal(calls[1][2].correctness,100);
  assert.equal(calls[1][2].testsExecuted,true);
});
test("invalid source never reaches executor",async()=>{
  const {queue,calls}=setup({files:{"../bad.java":"bad"}});
  await runOneJob({queue,enabled:true,executor:async()=>assert.fail()});
  assert.deepEqual(calls[1][2],{error:"Execution unavailable",testsExecuted:false});
});
test("incomplete test output fails closed",async()=>{
  const {queue,calls}=setup();
  await runOneJob({queue,enabled:true,executor:async()=>({tests:[]})});
  assert.equal(calls[1][2].testsExecuted,false);
  assert.equal("correctness" in calls[1][2],false);
});
test("executor error is sanitized",async()=>{
  const {queue,calls}=setup();
  await runOneJob({queue,enabled:true,executor:async()=>{throw new Error("private details");}});
  assert.deepEqual(calls[1][2],{error:"Execution unavailable",testsExecuted:false});
});
test("expired lease cannot be reported as recorded",async()=>{
  const {queue}=setup();
  queue.finish=async()=>false;
  assert.deepEqual(await runOneJob({queue,enabled:true,executor:async()=>output}),{status:"lease_lost"});
});
