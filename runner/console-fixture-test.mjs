import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import assert from "node:assert/strict";
import { verifyGeneratedJava } from "../server/verifyGeneratedJava.mjs";

// Local trusted fixtures ONLY. Never expose this observer to candidate or AI code.
const main = "class Main { public static void main(String[] args) { System.out.println(Cart.total(new java.util.Scanner(System.in).nextInt())); } }";
const artifact = {version:1,runtime:"java21",
  starterFiles:{"Main.java":main,"Cart.java":"class Cart { static int total(int n){return 0;} }"},
  referenceFiles:{"Main.java":main,"Cart.java":"class Cart { static int total(int n){return n*2;} }"},
  tests:[{id:"empty",description:"Empty cart"},{id:"total",description:"Two items"}]};
const manifest={protocol:"console-v1",entryClass:"Main",cases:[
  {id:"empty",stdin:"0\n",expectedStdout:"0\n"},
  {id:"total",stdin:"2\n",expectedStdout:"4\n"}]};
let sequence=0;
async function observe({files,entryClass,stdin}) {
  const dir=mkdtempSync(join(tmpdir(),"codlumi-console-"));
  const name="codlumi-console-"+process.pid+"-"+(++sequence);
  try {
    for(const [filename,source] of Object.entries(files)) writeFileSync(join(dir,filename),source);
    const result=spawnSync("docker",["run","--rm","-i","--name",name,"--network=none","--memory=512m","--cpus=1","--pids-limit=64","--read-only","--tmpfs","/tmp:rw,noexec,nosuid,size=64m","--cap-drop=ALL","--security-opt=no-new-privileges","--mount","type=bind,source="+dir+",target=/work,readonly","--entrypoint","/bin/sh","codlumi-java-runner:local","-c","javac -d /tmp /work/*.java && java -cp /tmp "+entryClass],{input:stdin,encoding:"utf8",timeout:15000,maxBuffer:65536});
    if(result.error) throw result.error;
    if(result.status!==0) throw new Error("Trusted fixture execution failed: "+String(result.stderr).slice(0,1000));
    return {exitCode:result.status,stdout:result.stdout};
  } finally {
    spawnSync("docker",["rm","-f",name],{timeout:10000,stdio:"ignore"});
    rmSync(dir,{recursive:true,force:true});
  }
}
const result=await verifyGeneratedJava({artifact,manifest,observe});
assert.deepEqual(result.reference.map(t=>t.status),["passed","passed"]);
assert.deepEqual(result.starter.map(t=>t.status),["passed","failed"]);
console.log("CODLUMI_CONSOLE_FIXTURE_PASSED");
