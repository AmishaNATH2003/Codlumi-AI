import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRuntimeHttps,listenLocalRuntime} from "./runtimeHttps.mjs";
import {createRuntimeService} from "./runtimeService.mjs";
import {createRuntimeTransport} from "./runtimeTransport.mjs";
import {createLocalConsoleFixtureAdapter} from "./localConsoleFixtureAdapter.mjs";
import {createIsolatedObserver} from "./isolatedObserver.mjs";
import {runOneJob} from "./worker.mjs";
import {Pool} from "pg";
import {createPostgresQueue} from "./postgresQueue.mjs";
import {randomUUID,randomBytes} from "node:crypto";

const main="class Main { public static void main(String[] args){System.out.println(Cart.total(new java.util.Scanner(System.in).nextInt()));} }";
const reference={"Main.java":main,"Cart.java":"class Cart { static int total(int n){return n*2;} }"};
const starter={"Main.java":main,"Cart.java":"class Cart { static int total(int n){return 0;} }"};
const manifest={protocol:"console-v1",entryClass:"Main",cases:[{id:"empty",stdin:"0\n",expectedStdout:"0\n"},{id:"total",stdin:"2\n",expectedStdout:"4\n"}]};
const token=randomBytes(32).toString("hex");
const execute=createLocalConsoleFixtureAdapter({trustedProjects:[reference,starter]});
const server=createRuntimeHttps({key:readFileSync(process.env.LOCAL_RUNTIME_TLS_KEY),cert:readFileSync(process.env.LOCAL_RUNTIME_TLS_CERT),handle:createRuntimeService({token,execute,enabled:true})});
const pool=new Pool({host:"127.0.0.1",port:15432,user:"postgres",password:"local-test-only",database:"postgres",max:1,connectionTimeoutMillis:5000,statement_timeout:10000});
let db;
try {
 db=await pool.connect();
 await db.query("begin");
 await db.query("lock table codlumi_private.execution_jobs in exclusive mode");
 const {rows:[pending]}=await db.query("select count(*)::int as count from codlumi_private.execution_jobs where status in ('queued','running')");
 assert.equal(pending.count,0,"Use an idle disposable test database");
 const owner=randomUUID(),artifact=randomUUID();
 await db.query("insert into auth.users(id) values($1)",[owner]);
 await db.query("insert into codlumi_private.generated_artifacts(id,user_id,version,artifact,manifest,verification) values($1,$2,1,$3,$4,'{}')",[artifact,owner,JSON.stringify({starterFiles:starter}),JSON.stringify(manifest)]);
 // Temporary test-only changes, rolled back even if grading fails.
 await db.query("alter table codlumi_private.execution_jobs drop constraint execution_generated_release_gate");
 await db.query("grant execute on function codlumi_private.read_generated_grading_manifest(uuid,uuid) to codlumi_execution_worker");
 const address=await listenLocalRuntime(server,{port:0});
 const generatedObserve=createIsolatedObserver({transport:async request=>{
  const observation=await createRuntimeTransport({endpoint:"https://127.0.0.1:"+address.port+"/execute",token})(request);
  console.log("Fixture observation:",JSON.stringify({stdin:request.stdin,...observation}));
  return observation;
 }});
 for(const [files,score] of [[reference,100],[starter,50]]){
  const {rows:[job]}=await db.query("insert into codlumi_private.execution_jobs(user_id,assessment_id,artifact_id,files) values($1,null,$2,$3) returning id",[owner,artifact,JSON.stringify(files)]);
  await db.query("set local role codlumi_execution_worker");
  const result=await runOneJob({queue:createPostgresQueue(db),enabled:true,generatedEnabled:true,generatedObserve,executor:async()=>{throw new Error("Unexpected predefined execution");}});
  const {rows:[row]}=await db.query("select result,files from codlumi_private.execution_jobs where id=$1",[job.id]);
  const stored=row.result;
  assert.deepEqual(row.files,{});
  await db.query("reset role");
  assert.equal(result.status,"recorded");
  console.log("Expected score:",score,"Actual result:",JSON.stringify(stored));
  assert.equal(stored.correctness,score);
  assert.equal(stored.testsExecuted,true);
  console.log("Worker received runtime results: "+score+"%");
 }
 console.log("Local database runtime integration passed");
} finally {
 try {if(db){try{await db.query("rollback");}finally{db.release();}}} finally {await pool.end();if(server.listening)await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});}
}
