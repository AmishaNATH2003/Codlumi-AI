import test from "node:test";
import assert from "node:assert/strict";
import { runtimeDeadlines } from "../runner/runtimeDeadlines.mjs";
import { createRuntimeService } from "../runner/runtimeService.mjs";
import { createRuntimeTransport } from "../runner/runtimeTransport.mjs";
import { createIsolatedObserver } from "../runner/isolatedObserver.mjs";

test("runtime profiles preserve standard limits and bound development startup waits", () => {
  assert.deepEqual(runtimeDeadlines(), {serviceMs:12000,transportMs:14000,observerMs:15000,socketMs:18000,consoleJobMs:30000});
  const limits=runtimeDeadlines("e2b-development");
  assert.ok(limits.serviceMs > 16013);
  assert.ok(limits.serviceMs < limits.transportMs && limits.transportMs < limits.observerMs &&
    limits.observerMs < limits.socketMs && limits.socketMs < limits.consoleJobMs && limits.consoleJobMs < 180000);
  assert.ok(Object.isFrozen(limits));
  for(const invalid of ["unknown", "constructor", "__proto__", 50000, {}]){
    assert.throws(()=>runtimeDeadlines(invalid),/Invalid runtime deadline profile/);
  }
});

test("service, transport and observer all select the same explicit profile", async t => {
  const timeouts=[];
  t.mock.method(AbortSignal,"timeout",ms=>{
    timeouts.push(ms);
    return new AbortController().signal;
  });
  const token="a".repeat(40);
  const input={files:{"Main.java":"class Main {}","Helper.java":"class Helper {}"},entryClass:"Main",stdin:""};
  const result={stdout:"ok",exitCode:0,timedOut:false,compileError:false,outputLimitExceeded:false};
  for(const deadlineProfile of ["standard","e2b-development"]){
    const handle=createRuntimeService({token,enabled:true,deadlineProfile,execute:async()=>result});
    const transport=createRuntimeTransport({endpoint:"https://fixture.example.test/execute",token,deadlineProfile,
      fetchImpl:async(_url,options)=>{
        const response=await handle({method:options.method,authorization:options.headers.Authorization,body:options.body,signal:options.signal});
        return Response.json(response.body,{status:response.status});
      }});
    const observe=createIsolatedObserver({transport,deadlineProfile});
    assert.deepEqual(await observe(input),result);
  }
  assert.deepEqual(timeouts,[15000,14000,12000,57000,55000,50000]);
});
