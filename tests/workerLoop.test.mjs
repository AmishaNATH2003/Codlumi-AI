import test from "node:test";
import assert from "node:assert/strict";
import { runWorkerLoop } from "../runner/workerLoop.mjs";
test("disabled loop does not claim", async()=>{
  await runWorkerLoop({});
});
test("idle polling stops on shutdown", async()=>{
  const controller=new AbortController();
  let claims=0;
  await runWorkerLoop({enabled:true,signal:controller.signal,executor:async()=>assert.fail(),
    queue:{expire:async()=>{},claim:async()=>{claims++;return null;}},
    wait:async(ms)=>{assert.equal(ms,2000);controller.abort();}
  });
  assert.equal(claims,1);
});
test("database failures back off with bounded delays and sanitized events",async()=>{
  const controller=new AbortController();
  const delays=[],events=[];
  await runWorkerLoop({enabled:true,signal:controller.signal,executor:async()=>assert.fail(),
    queue:{expire:async()=>{throw new Error("secret");}},
    onEvent:e=>events.push(e),
    wait:async(ms)=>{delays.push(ms);if(delays.length===7)controller.abort();}
  });
  assert.deepEqual(delays,[2000,4000,8000,16000,30000,30000,30000]);
  assert.ok(events.every(e=>JSON.stringify(e)==='{"status":"queue_error"}'));
});
