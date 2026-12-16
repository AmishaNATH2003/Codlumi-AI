import test from "node:test";
import assert from "node:assert/strict";
import {runOneGeneration} from "../runner/generationWorker.mjs";

for(const [name,generate,expected] of [
 ["provider overload",async()=>{throw new Error("Generation provider unavailable (HTTP 503)");},{stage:"generation",providerStatus:503}],
 ["private provider error",async()=>{throw new Error("private credential");},{stage:"generation"}],
 ["invalid JSON",async()=>"not JSON",{stage:"validation"}]
]){
 test("reports "+name+" without leaking details",async()=>{
  const events=[];
  let failed=0;
  const result=await runOneGeneration({
   enabled:true,generate,observe:async()=>assert.fail("Unexpected execution"),
   queue:{expire:async()=>{},claim:async()=>({id:"job",lease_id:"lease",user_id:"d0000000-0000-4000-8000-000000000001",difficulty:"beginner"}),fail:async()=>{failed++;return true;}},
   onDiagnostic:event=>events.push(event)
  });
  assert.deepEqual(result,{status:"failed"});
  assert.deepEqual(events,[expected]);
  assert.equal(failed,1);
 });
}
