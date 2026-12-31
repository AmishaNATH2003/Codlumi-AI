import test from "node:test";
import assert from "node:assert/strict";
import {createRuntimeService} from "../runner/runtimeService.mjs";

const token="a".repeat(40);
const payload={protocol:"console-v1",files:{"Main.java":"class Main {}","Helper.java":"class Helper {}"},entryClass:"Main",stdin:""};
const request={method:"POST",authorization:"Bearer "+token,body:JSON.stringify(payload)};
const result={stdout:"ok",exitCode:0,timedOut:false,compileError:false,outputLimitExceeded:false};
const service=(execute=async()=>result)=>createRuntimeService({token,execute,enabled:true});

test("runtime disabled by default",async()=>{
 const handle=createRuntimeService({token,execute:async()=>assert.fail("unexpected execution")});
 assert.equal((await handle(request)).status,503);
});
test("runtime rejects invalid credentials and methods",async()=>{
 const handle=service(async()=>assert.fail("unexpected execution"));
 assert.equal((await handle({...request,authorization:"Bearer wrong"})).status,401);
 assert.equal((await handle({...request,method:"GET"})).status,405);
 assert.throws(()=>createRuntimeService({token:"weak",execute:async()=>result}));
});
test("runtime rejects malformed and oversized projects",async()=>{
 const handle=service(async()=>assert.fail("unexpected execution"));
 for(const body of ["{","x".repeat(100001),JSON.stringify({...payload,files:{"../Main.java":"x","Helper.java":"x"}}),JSON.stringify({...payload,stdin:"x".repeat(4097)}),JSON.stringify({...payload,entryClass:"Missing"})]){
  assert.equal((await handle({...request,body})).status,400);
 }
});
test("runtime projects request and response fields",async()=>{
 const handle=service(async input=>{
  assert.deepEqual(Object.keys(input).sort(),["entryClass","files","signal","stdin"]);
  return {...result,secret:"hidden"};
 });
 const response=await handle({...request,body:JSON.stringify({...payload,expectedStdout:"secret"})});
 assert.deepEqual(response,{status:200,body:result});
});
test("runtime rejects concurrent execution and releases slot",async()=>{
 let release;
 const pending=new Promise(resolve=>{release=resolve;});
 const handle=service(async()=>{await pending;return result;});
 const first=handle(request);
 assert.equal((await handle(request)).status,503);
 release();
 assert.equal((await first).status,200);
 assert.equal((await handle(request)).status,200);
});
test("runtime sanitizes backend failures and invalid results",async()=>{
 for(const execute of [async()=>{throw new Error("private secret");},async()=>({...result,stdout:"x".repeat(8193)})]){
  const handle=service(execute);
  assert.deepEqual(await handle(request),{status:503,body:{error:"Runtime unavailable"}});
 }
});
test("runtime rejects cancelled requests and discards cancelled results",async()=>{
 const controller=new AbortController();
 const handle=service(async()=>{controller.abort();return result;});
 assert.equal((await handle({...request,signal:controller.signal})).status,503);
 const blocked=service(async()=>assert.fail("unexpected execution"));
 assert.equal((await blocked({...request,signal:controller.signal})).status,503);
});
