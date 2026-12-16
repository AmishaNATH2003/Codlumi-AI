import test from "node:test";
import assert from "node:assert/strict";
import {createGeneratedGemini} from "../server/generatedGemini.mjs";

const success=()=>Response.json({candidates:[{finishReason:"STOP",content:{parts:[{text:"{}"}]}}]});
function fixture(statuses){
 const delays=[];
 let calls=0;
 const generate=createGeneratedGemini({apiKey:"test-only",wait:async ms=>{delays.push(ms);},fetchImpl:async()=>{
  const status=statuses[calls++];
  return status===200?success():new Response("unavailable",{status});
 }});
 return {generate,delays,calls:()=>calls};
}
test("generation recovers from temporary provider failures",async()=>{
 const f=fixture([503,502,200]);
 assert.equal(await f.generate({prompt:"test"}),"{}");
 assert.equal(f.calls(),3);
 assert.deepEqual(f.delays,[1000,2000]);
});
test("generation stops after two retries",async()=>{
 const f=fixture([503,503,503]);
 await assert.rejects(f.generate({prompt:"test"}),/HTTP 503/);
 assert.equal(f.calls(),3);
});
for(const status of [401,403,429]){
 test("generation does not retry HTTP "+status,async()=>{
  const f=fixture([status]);
  await assert.rejects(f.generate({prompt:"test"}),new RegExp("HTTP "+status));
  assert.equal(f.calls(),1);
  assert.deepEqual(f.delays,[]);
 });
}
test("cancelled generation never contacts provider",async()=>{
 const f=fixture([200]);
 await assert.rejects(f.generate({prompt:"test",signal:AbortSignal.abort()}));
 assert.equal(f.calls(),0);
});
