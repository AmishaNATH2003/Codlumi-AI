// Simulated slow E2B provisioning through the real loopback HTTPS transport.
// No E2B credential, database, Docker container or ledger reservation required.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { createE2BConsoleAdapter } from "./e2bConsoleAdapter.mjs";
import { createRuntimeService } from "./runtimeService.mjs";
import { createConsoleFixtureHttpsTransport } from "./consoleFixtureHttpsTransport.mjs";
import { createIsolatedObserver } from "./isolatedObserver.mjs";
import { runOneJob } from "./worker.mjs";

const [keyPath,certPath]=process.argv.slice(2);
assert.ok(keyPath && certPath,"Usage: node runner/runtime-deadline-test.mjs <test-key.pem> <test-cert.pem>");
const deadlineProfile="e2b-development";
const token=randomBytes(32).toString("hex");
const files={"Main.java":"class Main {}","Helper.java":"class Helper {}"};
const manifest={protocol:"console-v1",entryClass:"Main",cases:[
  {id:"first",stdin:"0",expectedStdout:"0"},
  {id:"second",stdin:"1",expectedStdout:"2"},
]};
let created=0, reserved=0, killed=0;
const execute=createE2BConsoleAdapter({templateId:"simulated-template",enabled:true,maxSessions:1,
 reserve:async()=>{reserved++;},
 createSandbox:async(_id,options)=>{
  created++;
  assert.equal(options.timeoutMs,30000);
  assert.equal(options.requestTimeoutMs,30000);
  assert.equal(options.retries,0);
  assert.equal(options.allowInternetAccess,false);
  assert.equal(options.network.allowPublicTraffic,false);
  console.log("Simulating 16.5-second sandbox startup (no provider API call)...");
  await sleep(16500);
  return {
    files:{write:async()=>{}},
    commands:{run:async(command,options)=>{
      assert.equal(options.timeoutMs,5000);
      if(command.includes("javac"))return {exitCode:0};
      if(command.includes("/bin/java ")){
        assert.match(command,/timeout -k 1s 3s/);
        return {exitCode:0};
      }
      return {exitCode:0,stdout:command.includes("codlumi-out")?"42\n":""};
    }},
    kill:async()=>{killed++;return true;},
  };
 }});
const handle=createRuntimeService({token,execute,enabled:true,deadlineProfile});
const fixture=await createConsoleFixtureHttpsTransport({token,handle,keyPath,certPath,deadlineProfile});
try{
 const observe=createIsolatedObserver({transport:fixture.transport,deadlineProfile});
 let recorded;
 const queue={
  expire:async()=>{},
  claim:async()=>({id:"job",lease_id:"lease",job_kind:"console",assessment_id:null,artifact_id:"artifact",files,stdin:"21\n"}),
  readGeneratedManifest:async()=>manifest,
  finish:async(id,lease,result)=>{assert.equal(id,"job");assert.equal(lease,"lease");recorded=result;return true;},
 };
 const start=Date.now();
 const worker=await runOneJob({queue,executor:async()=>assert.fail("wrong executor"),generatedObserve:observe,enabled:true,generatedEnabled:true,consoleEnabled:true,deadlineProfile});
 assert.equal(worker.status,"recorded");
 assert.equal(recorded.kind,"console");
 assert.equal(recorded.outcome,"exited");
 assert.equal(recorded.stdout,"42\n");
 assert.equal(recorded.testsExecuted,false);
 assert.equal(created,1);
 assert.equal(reserved,1);
 assert.equal(killed,1);
 assert.ok(Date.now()-start>=16000);
 console.log("CODLUMI_E2B_STARTUP_DEADLINE_REGRESSION_PASSED");
}finally{await fixture.close();}
