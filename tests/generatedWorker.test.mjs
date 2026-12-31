import test from "node:test";
import assert from "node:assert/strict";
import {runOneJob} from "../runner/worker.mjs";
const job={id:"job",lease_id:"lease",assessment_id:null,artifact_id:"artifact",files:{"Main.java":"source","Cart.java":"source"}};
const manifest={protocol:"console-v1",entryClass:"Main",cases:[{id:"first",stdin:"1",expectedStdout:"secret1"},{id:"second",stdin:"2",expectedStdout:"secret2"}]};
function fixture(){
 const calls=[];
 const queue={expire:async()=>{},claim:async()=>job,readGeneratedManifest:async(...args)=>{calls.push(["manifest",...args]);return manifest;},finish:async(...args)=>{calls.push(["finish",...args]);return true;}};
 return {calls,queue,executor:async()=>assert.fail("Wrong executor"),generatedObserve:async r=>({exitCode:0,stdout:"secret"+r.stdin}),enabled:true};
}
test("generated path uses leased manifest and sanitized outcomes",async()=>{
 const f=fixture();
 assert.deepEqual(await runOneJob({...f,generatedEnabled:true}),{status:"recorded"});
 assert.deepEqual(f.calls[0],["manifest","job","lease"]);
 assert.deepEqual(f.calls[1],["finish","job","lease",{passed:2,total:2,correctness:100,testsExecuted:true,tests:[{id:"first",status:"passed"},{id:"second",status:"passed"}]}]);
});
test("generated execution disabled by default",async()=>{
 const f=fixture(); f.generatedObserve=async()=>assert.fail();
 await runOneJob(f);
 assert.deepEqual(f.calls,[["finish","job","lease",{error:"Execution unavailable",testsExecuted:false}]]);
});
test("manifest lookup failure fails closed",async()=>{
 const f=fixture(); f.queue.readGeneratedManifest=async()=>{throw new Error("private data");}; f.generatedObserve=async()=>assert.fail();
 await runOneJob({...f,generatedEnabled:true});
 assert.deepEqual(f.calls,[["finish","job","lease",{error:"Execution unavailable",testsExecuted:false}]]);
});
test("lost lease cannot report recorded result",async()=>{
 const f=fixture(); f.queue.finish=async()=>false;
 assert.deepEqual(await runOneJob({...f,generatedEnabled:true}),{status:"lease_lost"});
});
