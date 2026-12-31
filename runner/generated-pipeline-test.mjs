// Local trusted fixture only. Never pass user or AI-generated source to this test.
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdtempSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import {runOneJob} from "./worker.mjs";
import {createIsolatedObserver} from "./isolatedObserver.mjs";
const files={"Main.java":"import java.util.Scanner; public class Main { public static void main(String[] args) { System.out.println(Cart.total(new Scanner(System.in).nextInt())); }}","Cart.java":"public class Cart { static int total(int n) { return n*2; }}"};
const manifest={protocol:"console-v1",entryClass:"Main",cases:[{id:"zero",stdin:"0\n",expectedStdout:"0\n"},{id:"two",stdin:"2\n",expectedStdout:"4\n"}]};
const observe=createIsolatedObserver({transport:async request=>{
 assert.deepEqual(request.files,files);
 assert.equal(request.entryClass,"Main");
 assert.ok(manifest.cases.some(c=>c.stdin===request.stdin));
 const dir=mkdtempSync(join(tmpdir(),"codlumi-fixture-"));
 const name="codlumi-fixture-"+randomUUID();
 try {
  for(const [file,source] of Object.entries(files)) writeFileSync(join(dir,file),source);
  const r=spawnSync("docker",["run","--rm","-i","--name",name,"--network","none","--memory","512m","--cpus","1","--pids-limit","64","--read-only","--tmpfs","/tmp:rw,noexec,nosuid,size=64m","--cap-drop","ALL","--security-opt","no-new-privileges","--mount","type=bind,source="+dir+",target=/work,readonly","--entrypoint","/bin/sh","codlumi-java-runner:local","-c","javac -d /tmp /work/*.java && java -cp /tmp Main"],{input:request.stdin,encoding:"utf8",timeout:12000,maxBuffer:65536});
  if(r.error||r.status!==0) throw new Error("Trusted fixture execution failed");
  return {exitCode:0,stdout:r.stdout,timedOut:false,compileError:false,outputLimitExceeded:false};
 } finally {
  spawnSync("docker",["rm","-f",name],{timeout:5000,stdio:"ignore"});
  rmSync(dir,{recursive:true,force:true});
 }
}});
let recorded;
const queue={expire:async()=>{},claim:async()=>({id:"fixture",lease_id:"lease",artifact_id:"artifact",assessment_id:null,files}),readGeneratedManifest:async(id,lease)=>{assert.equal(id,"fixture");assert.equal(lease,"lease");return manifest;},finish:async(id,lease,result)=>{recorded=result;return true;}};
assert.deepEqual(await runOneJob({queue,executor:async()=>assert.fail(),generatedObserve:observe,generatedEnabled:true,enabled:true}),{status:"recorded"});
assert.deepEqual(recorded,{passed:2,total:2,correctness:100,testsExecuted:true,tests:[{id:"zero",status:"passed"},{id:"two",status:"passed"}]});
console.log("CODLUMI_GENERATED_PIPELINE_PASSED");
