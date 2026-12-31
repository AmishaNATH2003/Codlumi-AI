import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRuntimeHttps,listenLocalRuntime} from "./runtimeHttps.mjs";
import {createRuntimeService} from "./runtimeService.mjs";
import {createRuntimeTransport} from "./runtimeTransport.mjs";
import {createLocalConsoleFixtureAdapter} from "./localConsoleFixtureAdapter.mjs";
import {createIsolatedObserver} from "./isolatedObserver.mjs";
import {runOneJob} from "./worker.mjs";
import {randomBytes} from "node:crypto";

const main="class Main { public static void main(String[] args){System.out.println(Cart.total(new java.util.Scanner(System.in).nextInt()));} }";
const reference={"Main.java":main,"Cart.java":"class Cart { static int total(int n){return n*2;} }"};
const starter={"Main.java":main,"Cart.java":"class Cart { static int total(int n){return 0;} }"};
const manifest={protocol:"console-v1",entryClass:"Main",cases:[{id:"empty",stdin:"0\n",expectedStdout:"0\n"},{id:"total",stdin:"2\n",expectedStdout:"4\n"}]};
const token=randomBytes(32).toString("hex");
const execute=createLocalConsoleFixtureAdapter({trustedProjects:[reference,starter]});
const server=createRuntimeHttps({key:readFileSync(process.env.LOCAL_RUNTIME_TLS_KEY),cert:readFileSync(process.env.LOCAL_RUNTIME_TLS_CERT),handle:createRuntimeService({token,execute,enabled:true})});
try {
 const address=await listenLocalRuntime(server,{port:0});
 const generatedObserve=createIsolatedObserver({transport:createRuntimeTransport({endpoint:"https://127.0.0.1:"+address.port+"/execute",token})});
 for(const [files,score] of [[reference,100],[starter,50]]){
  let stored;
  const queue={
   expire:async()=>{},
   claim:async()=>({id:"local-job",lease_id:"local-lease",artifact_id:"local-artifact",assessment_id:null,files}),
   readGeneratedManifest:async(id,lease)=>{assert.equal(id,"local-job");assert.equal(lease,"local-lease");return manifest;},
   finish:async(id,lease,result)=>{assert.equal(id,"local-job");assert.equal(lease,"local-lease");stored=result;return true;}
  };
  const result=await runOneJob({queue,enabled:true,generatedEnabled:true,generatedObserve,executor:async()=>{throw new Error("Unexpected predefined execution");}});
  assert.equal(result.status,"recorded");
  assert.equal(stored.correctness,score);
  assert.equal(stored.testsExecuted,true);
  console.log("Worker received runtime results: "+score+"%");
 }
 console.log("Local worker HTTPS integration passed");
} finally {
 await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
}
