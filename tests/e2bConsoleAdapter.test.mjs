import test from "node:test";
import assert from "node:assert/strict";
import {createE2BConsoleAdapter} from "../runner/e2bConsoleAdapter.mjs";

const project={files:{"Main.java":"class Main {}","Cart.java":"class Cart {}"},entryClass:"Main",stdin:"21 2"};
function fixture({compile=0,exit=0,stdout="42\n",cleanupFails=false,enabled=true,maxSessions=1}={}){
 const calls=[],writes=[];
 let killed=0;
 const execute=createE2BConsoleAdapter({templateId:"test-template",enabled,maxSessions,createSandbox:async(id,options)=>{
  calls.push({id,options});
  return {files:{write:async(path,value)=>{writes.push([path,value]);}},commands:{run:async(command)=>{
   calls.push(command);
   const result=command.includes("javac")?{exitCode:compile}:command.includes("head -c")?{exitCode:0,stdout}:{exitCode:exit};
   if(result.exitCode)throw Object.assign(new Error("Command failed"),{result});
   return result;
  }},kill:async()=>{killed++;if(cleanupFails)throw new Error("Cleanup failed");}};
 }});
 return {execute,calls,writes,killed:()=>killed};
}
test("compiles multiple files, supplies input and closes sandbox",async()=>{
 const f=fixture();
 assert.deepEqual(await f.execute(project),{stdout:"42\n",exitCode:0,timedOut:false,compileError:false,outputLimitExceeded:false});
 assert.equal(f.killed(),1);
 assert.deepEqual(f.writes,[["/tmp/Main.java",project.files["Main.java"]],["/tmp/Cart.java",project.files["Cart.java"]],["/tmp/codlumi-input",project.stdin]]);
 assert.equal(f.calls[0].options.timeoutMs,30000);
 assert.equal(f.calls[0].options.requestTimeoutMs,30000);
 assert.equal(f.calls[0].options.retries,0);
 assert.equal(f.calls[0].options.allowInternetAccess,false);
 assert.equal(f.calls[0].options.network.allowPublicTraffic,false);
});
test("compile failure skips execution",async()=>{
 const f=fixture({compile:1});
 assert.equal((await f.execute(project)).compileError,true);
 assert.equal(f.calls.length,2);
 assert.equal(f.killed(),1);
});
test("runtime failure is distinct from compilation failure",async()=>{
 const f=fixture({exit:1});
 const r=await f.execute(project);
 assert.equal(r.exitCode,1);assert.equal(r.compileError,false);assert.equal(f.killed(),1);
});
test("timeout exit is classified",async()=>{
 const f=fixture({exit:124});
 assert.equal((await f.execute(project)).timedOut,true);
 assert.equal(f.killed(),1);
});
test("oversized output is flagged",async()=>{
 const f=fixture({stdout:"x".repeat(8193)});
 const r=await f.execute(project);
 assert.equal(r.outputLimitExceeded,true);assert.equal(r.stdout.length,8192);
});
test("disabled and invalid projects do not create sandboxes",async()=>{
 const f=fixture({enabled:false});
 await assert.rejects(f.execute(project));
 assert.equal(f.calls.length,0);
 const g=fixture();
 await assert.rejects(g.execute({...project,entryClass:"Main;ls"}));
 assert.equal(g.calls.length,0);
});
test("session limit rejects additional execution",async()=>{
 const f=fixture();
 await f.execute(project);
 await assert.rejects(f.execute(project));
 assert.equal(f.killed(),1);
});
test("cleanup failure quarantines adapter",async()=>{
 const f=fixture({cleanupFails:true,maxSessions:2});
 await assert.rejects(f.execute(project),/cleanup failed/i);
 await assert.rejects(f.execute(project),/unavailable/i);
 assert.equal(f.killed(),1);
});
test("pre-cancelled request does not create sandbox",async()=>{
 const f=fixture();
 const controller=new AbortController();controller.abort();
 await assert.rejects(f.execute({...project,signal:controller.signal}));
 assert.equal(f.calls.length,0);
});

test("cancellation during provisioning cleans up the late sandbox without executing",async()=>{
 const controller=new AbortController();
 let resolveCreation, markStarted, killed=0, writes=0;
 const started=new Promise(resolve=>{markStarted=resolve;});
 const creation=new Promise(resolve=>{resolveCreation=resolve;});
 const execute=createE2BConsoleAdapter({templateId:"test-template",enabled:true,maxSessions:1,createSandbox:async()=>{
  markStarted();return creation;
 }});
 const pending=execute({...project,signal:controller.signal});
 const rejected=assert.rejects(pending,{name:"AbortError"});
 await started;
 controller.abort();
 resolveCreation({files:{write:async()=>{writes++;}},commands:{run:async()=>assert.fail("unexpected execution")},kill:async()=>{killed++;return true;}});
 await rejected;
 assert.equal(writes,0);
 assert.equal(killed,1);
});
