import test from "node:test";
import assert from "node:assert/strict";
import {runOneGeneration} from "../runner/generationWorker.mjs";
const id="11111111-1111-4111-8111-111111111111";
const fixture={title:"Cart totals",description:"Fix totals",instructions:["Return correct totals"],artifact:{version:1,runtime:"java21",starterFiles:{"Main.java":"broken","Cart.java":"helper"},referenceFiles:{"Main.java":"fixed","Cart.java":"helper"},tests:[{id:"one",description:"First total"},{id:"two",description:"Second total"}]},manifest:{protocol:"console-v1",entryClass:"Main",cases:[{id:"one",stdin:"1",expectedStdout:"2"},{id:"two",stdin:"2",expectedStdout:"4"}]}};
function setup(){
 const calls=[];
 const queue={expire:async()=>calls.push("expire"),claim:async()=>({id,user_id:id,lease_id:id,difficulty:"beginner"}),publish:async(j,l,data)=>{calls.push("publish");assert.equal(j,id);assert.equal(l,id);assert.equal(data.metadata.title,fixture.title);return id;},fail:async()=>{calls.push("fail");return true;}};
 const options={queue,enabled:true,generate:async()=>JSON.stringify(fixture),observe:async({files,stdin})=>({stdout:files["Main.java"]==="fixed"?String(Number(stdin)*2):"0",exitCode:0,timedOut:false,compileError:false,outputLimitExceeded:false})};
 return {calls,options,queue};
}
test("disabled worker does not touch queue",async()=>{assert.deepEqual(await runOneGeneration({enabled:false}),{status:"disabled"});});
test("verified candidate publishes once",async()=>{const {calls,options}=setup();assert.deepEqual(await runOneGeneration(options),{status:"completed"});assert.deepEqual(calls,["expire","publish"]);});
test("invalid AI JSON fails without publication",async()=>{const {calls,options}=setup();options.generate=async()=>"{invalid";assert.deepEqual(await runOneGeneration(options),{status:"failed"});assert.deepEqual(calls,["expire","fail"]);});
test("incorrect reference fails without publication",async()=>{const {calls,options}=setup();options.observe=async()=>({stdout:"wrong",exitCode:0,timedOut:false,compileError:false,outputLimitExceeded:false});assert.deepEqual(await runOneGeneration(options),{status:"failed"});assert.deepEqual(calls,["expire","fail"]);});
test("expired publication lease cannot complete",async()=>{const {options,queue}=setup();queue.publish=async()=>null;queue.fail=async()=>false;assert.deepEqual(await runOneGeneration(options),{status:"lease_lost"});});
test("empty queue returns idle",async()=>{const {options,queue}=setup();queue.claim=async()=>null;assert.deepEqual(await runOneGeneration(options),{status:"idle"});});
