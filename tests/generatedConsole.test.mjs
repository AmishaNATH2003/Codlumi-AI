import test from "node:test";
import assert from "node:assert/strict";
import { runGeneratedConsole } from "../runner/generatedConsole.mjs";
import { runOneJob } from "../runner/worker.mjs";
import {createRuntimeTransport} from "../runner/runtimeTransport.mjs";
import {createRuntimeService} from "../runner/runtimeService.mjs";
import {createIsolatedObserver} from "../runner/isolatedObserver.mjs";
import {createE2BConsoleAdapter} from "../runner/e2bConsoleAdapter.mjs";
import {createExecutionAdmission} from "../server/executionAdmission.mjs";

const files = {"Main.java":"class Main {}","Cart.java":"class Cart {}"};
const manifest = {protocol:"console-v1",entryClass:"Main",cases:[
  {id:"first",stdin:"HIDDEN_1",expectedStdout:"ANSWER_1"},
  {id:"second",stdin:"HIDDEN_2",expectedStdout:"ANSWER_2"},
]};
const observed = { stdout:"hello", stderr:"", exitCode:0, timedOut:false, compileError:false, outputLimitExceeded:false };
const request = { files, manifest, stdin:"user input" };

test("console executes one learner-input run with no hidden data or grading score", async()=>{
  let calls=0;
  const result=await runGeneratedConsole({...request,observe:async value=>{
    calls++;
    assert.equal(value.stdin,"user input");
    assert.equal(value.entryClass,"Main");
    assert.equal(value.includeDiagnostics,true);
    assert.deepEqual(Object.keys(value).sort(),["entryClass","files","includeDiagnostics","signal","stdin"]);
    return {...observed,expectedStdout:"private",score:100};
  }});
  assert.equal(calls,1);
  assert.deepEqual(result,{kind:"console",outcome:"exited",stdout:"hello",stderr:"",exitCode:0,outputLimitExceeded:false,testsExecuted:false});
  assert.doesNotMatch(JSON.stringify(result),/HIDDEN|ANSWER|score|correctness|private/);
});

test("console distinguishes compiler, runtime, timeout and output limit failures", async()=>{
  for(const [patch,outcome] of [
    [{compileError:true,exitCode:1,stderr:"Main.java:1: error"},"compile_error"],
    [{exitCode:1,stderr:"Exception"},"runtime_error"],
    [{timedOut:true,exitCode:124},"timeout"],
    [{outputLimitExceeded:true},"output_limit"],
  ]){
    const result=await runGeneratedConsole({...request,observe:async()=>({...observed,...patch})});
    assert.equal(result.outcome,outcome);
    assert.equal(result.testsExecuted,false);
  }
});

test("console rejects malformed files, oversized input, cancellation and invalid observations",async()=>{
  for(const patch of [{files:{...files,"../Bad.java":"x"}},{stdin:"x".repeat(4097)},{signal:AbortSignal.abort()}]){
    await assert.rejects(runGeneratedConsole({...request,...patch,observe:async()=>assert.fail("unexpected observation")}));
  }
  for(const patch of [{stderr:undefined},{stdout:"€".repeat(3000)},{exitCode:"0"},{outputLimitExceeded:undefined}]){
    await assert.rejects(runGeneratedConsole({...request,observe:async()=>({...observed,...patch})}));
  }
  const result=await runGeneratedConsole({...request,observe:async()=>({...observed,stdout:"a\u001b[31m\u0000\n"})});
  assert.equal(result.stdout,"a[31m\n");
});

function queueFixture(jobPatch={}){
  const job={id:"job",lease_id:"lease",assessment_id:null,artifact_id:"artifact",job_kind:"console",files,stdin:"user input",...jobPatch};
  const calls=[];
  const queue={expire:async()=>{},claim:async()=>job,readGeneratedManifest:async(...args)=>{calls.push(["manifest",...args]);return manifest;},finish:async(...args)=>{calls.push(["finish",...args]);return true;}};
  return {queue,calls};
}

test("worker requires both gates and reads the current leased manifest",async()=>{
  for(const flags of [{generatedEnabled:true},{consoleEnabled:true},{}]){
    const f=queueFixture();
    await runOneJob({...f,...flags,enabled:true,executor:async()=>assert.fail(),generatedObserve:async()=>assert.fail()});
    assert.deepEqual(f.calls,[["finish","job","lease",{error:"Execution unavailable",testsExecuted:false}]]);
  }
  const f=queueFixture();
  const result=await runOneJob({...f,enabled:true,generatedEnabled:true,consoleEnabled:true,executor:async()=>assert.fail(),generatedObserve:async r=>{assert.equal(r.stdin,"user input");return observed;}});
  assert.equal(result.status,"recorded");
  assert.deepEqual(f.calls[0],["manifest","job","lease"]);
  assert.equal(f.calls[1][3].kind,"console");
  assert.equal(f.calls[1][3].testsExecuted,false);
});

test("console cannot run an ordinary or unbound project",async()=>{
  const f=queueFixture({artifact_id:null,assessment_id:1});
  await runOneJob({...f,enabled:true,generatedEnabled:true,consoleEnabled:true,executor:async()=>assert.fail(),generatedObserve:async()=>assert.fail()});
  assert.deepEqual(f.calls,[["finish","job","lease",{error:"Execution unavailable",testsExecuted:false}]]);
});

test("console admission parameterizes only authenticated owner, artifact, source, input",async()=>{
  const backend=createExecutionAdmission({query:async(sql,args)=>{
    assert.match(sql,/admit_generated_console\(\$1::uuid,\$2::uuid,\$3::jsonb,\$4::text\)/);
    assert.deepEqual(args,["owner","artifact",JSON.stringify(files),"user input"]);
    return {rows:[{id:"job"}]};
  }});
  assert.deepEqual(await backend.submitConsole("owner","artifact",files,"user input"),{id:"job",status:"queued"});
});

test("authenticated isolated transport returns diagnostics only for explicit console runs",async()=>{
  const token="a".repeat(40);
  const handle=createRuntimeService({token,enabled:true,execute:async value=>{
    assert.equal(value.stdin,"user input");
    return {...observed,stderr:"compile diagnostic",private:"never exposed"};
  }});
  const transport=createRuntimeTransport({endpoint:"https://runtime.example.test/execute",token,fetchImpl:async(_url,options)=>{
    const answer=await handle({method:options.method,authorization:options.headers.Authorization,body:options.body,signal:options.signal});
    return Response.json(answer.body,{status:answer.status});
  }});
  const observe=createIsolatedObserver({transport});
  const consoleResult=await runGeneratedConsole({...request,observe});
  assert.equal(consoleResult.stderr,"compile diagnostic");
  assert.equal(Object.hasOwn(consoleResult,"private"),false);
  const gradingObservation=await observe({files,entryClass:"Main",stdin:"user input"});
  assert.equal(Object.hasOwn(gradingObservation,"stderr"),false);
});

test("adapter captures bounded compiler diagnostics only in console mode and always cleans up",async()=>{
  let killed=0; const calls=[];
  const execute=createE2BConsoleAdapter({templateId:"test",enabled:true,maxSessions:2,createSandbox:async()=>({
    files:{write:async()=>{}},
    commands:{run:async command=>{
      calls.push(command);
      return command.includes("javac")?{exitCode:1}:{exitCode:0,stdout:"error: invalid source"};
    }},
    kill:async()=>{killed++},
  })});
  const req={files,entryClass:"Main",stdin:""};
  const result=await execute({...req,includeDiagnostics:true});
  assert.equal(result.compileError,true);
  assert.equal(result.stderr,"error: invalid source");
  assert.ok(calls.some(command=>command.includes("head -c 8193 /tmp/codlumi-compile-out")));
  calls.length=0;
  const grading=await execute(req);
  assert.equal(Object.hasOwn(grading,"stderr"),false);
  assert.equal(calls.length,1);
  assert.equal(killed,2);
});
