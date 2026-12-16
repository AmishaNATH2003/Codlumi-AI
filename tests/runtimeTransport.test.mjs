import test from "node:test";
import assert from "node:assert/strict";
import {createRuntimeTransport} from "../runner/runtimeTransport.mjs";

const config={endpoint:"https://runtime.example.test/observe",token:"a".repeat(40)};
const request={files:{"Main.java":"class Main {}","Helper.java":"class Helper {}"},entryClass:"Main",stdin:"hello"};
test("runtime transport sends only source and input with authentication",async()=>{
 const expected={stdout:"hello",exitCode:0,timedOut:false,compileError:false,outputLimitExceeded:false};
 const run=createRuntimeTransport({...config,fetchImpl:async(url,options)=>{
  assert.equal(url,config.endpoint);
  assert.equal(options.redirect,"error");
  assert.equal(options.headers.Authorization,"Bearer "+config.token);
  assert.deepEqual(JSON.parse(options.body),{protocol:"console-v1",...request});
  return Response.json(expected);
 }});
 assert.deepEqual(await run({...request,expectedStdout:"secret",apiKey:"secret"}),expected);
});
test("runtime rejects insecure endpoints and weak credentials",()=>{
 for(const endpoint of ["http://runtime.example.test","https://user:pass@runtime.example.test","https://runtime.example.test?token=x"]) assert.throws(()=>createRuntimeTransport({...config,endpoint}));
 assert.throws(()=>createRuntimeTransport({...config,token:"short"}));
});
test("runtime rejects invalid project before network access",async()=>{
 const run=createRuntimeTransport({...config,fetchImpl:async()=>assert.fail("Unexpected network call")});
 for(const invalid of [{files:{"../Main.java":"x","Helper.java":"x"}},{files:{"Main.java":"x".repeat(12001),"Helper.java":"x"}},{entryClass:"Missing"},{stdin:"x".repeat(4097)}]) await assert.rejects(run({...request,...invalid}),/Invalid runtime/);
});
test("runtime rejects oversized and malformed responses",async()=>{
 for(const body of ["x".repeat(65537),"not json"]){
  const run=createRuntimeTransport({...config,fetchImpl:async()=>new Response(body)});
  await assert.rejects(run(request));
 }
});
test("runtime rejects provider failures without returning response details",async()=>{
 const run=createRuntimeTransport({...config,fetchImpl:async()=>new Response("private detail",{status:503})});
 await assert.rejects(run(request),{message:"Runtime unavailable"});
});
test("runtime does not send pre-aborted requests",async()=>{
 const run=createRuntimeTransport({...config,fetchImpl:async()=>assert.fail("Unexpected network call")});
 const controller=new AbortController();
 controller.abort();
 await assert.rejects(run({...request,signal:controller.signal}),{name:"AbortError"});
});
test("runtime forwards cancellation to active request",async()=>{
 const controller=new AbortController();
 const run=createRuntimeTransport({...config,fetchImpl:async(_url,{signal})=>{
  controller.abort();
  signal.throwIfAborted();
 }});
 await assert.rejects(run({...request,signal:controller.signal}),{name:"AbortError"});
});
