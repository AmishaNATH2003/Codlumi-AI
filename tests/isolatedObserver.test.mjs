import test from "node:test";
import assert from "node:assert/strict";
import {createIsolatedObserver} from "../runner/isolatedObserver.mjs";
const request={files:{"Main.java":"source"},entryClass:"Main",stdin:"1"};
const valid={timedOut:false,compileError:false,outputLimitExceeded:false,exitCode:0,stdout:"2"};
test("projects only trusted observation fields",async()=>{
 const observe=createIsolatedObserver({transport:async r=>{
  assert.deepEqual(Object.keys(r).sort(),["entryClass","files","signal","stdin"]);
  return {...valid,stderr:"private",credentials:"private"};
 }});
 assert.deepEqual(await observe(request),valid);
});
test("rejects malformed and oversized responses",async()=>{
 for(const response of [null,{...valid,exitCode:"0"},{...valid,stdout:"x".repeat(8193)},{...valid,timedOut:undefined}]){
  const observe=createIsolatedObserver({transport:async()=>response});
  await assert.rejects(observe(request),/Invalid isolated observation/);
 }
});
test("pre-aborted request never calls transport",async()=>{
 const observe=createIsolatedObserver({transport:async()=>assert.fail()});
 await assert.rejects(observe({...request,signal:AbortSignal.abort()}));
});
test("cancellation stops waiting even if transport ignores signal",async()=>{
 const controller=new AbortController();
 let transportSignal;
 const observe=createIsolatedObserver({transport:r=>{
  transportSignal=r.signal;
  controller.abort(new Error("cancelled"));
  return new Promise(()=>{});
 }});
 await assert.rejects(observe({...request,signal:controller.signal}),/cancelled/);
 assert.equal(transportSignal.aborted,true);
});
test("transport failure propagates",async()=>{
 const observe=createIsolatedObserver({transport:async()=>{throw new Error("unavailable");}});
 await assert.rejects(observe(request),/unavailable/);
});
