import assert from "node:assert/strict";
import {Pool} from "pg";
import {createRuntimeTransport} from "./runtimeTransport.mjs";
import {createIsolatedObserver} from "./isolatedObserver.mjs";
import {createPostgresQueue} from "./postgresQueue.mjs";
import {runOneJob} from "./worker.mjs";

assert.equal(process.env.GENERATED_LIVE_GRADING_TEST,"1","Explicit local test opt-in required");
const id=process.argv[2];
assert.match(id??"",/^[0-9a-f-]{36}$/i);
const endpoint=new URL(process.env.LOCAL_RUNTIME_ENDPOINT);
assert.equal(endpoint.hostname,"127.0.0.1");
const generatedObserve=createIsolatedObserver({transport:createRuntimeTransport({endpoint:endpoint.href,token:process.env.LOCAL_RUNTIME_TOKEN,deadlineProfile:"e2b-development"}),deadlineProfile:"e2b-development"});
const pool=new Pool({host:"127.0.0.1",port:15432,user:"postgres",password:"local-test-only",database:"postgres",max:1,connectionTimeoutMillis:5000,statement_timeout:10000});
let db;
try{
 db=await pool.connect();
 await db.query("begin");
 await db.query("lock table codlumi_private.execution_jobs in exclusive mode");
 const {rows:[pending]}=await db.query("select count(*)::int as count from codlumi_private.execution_jobs where status in ('queued','running')");
 assert.equal(pending.count,0,"Use an idle disposable database");
 const {rows:[project]}=await db.query("select user_id,artifact,manifest from codlumi_private.generated_artifacts where id=$1",[id]);
 assert.ok(project,"Published artifact required");
 assert.equal(project.artifact.runtime,"java21");
 assert.equal(project.manifest.cases.length,2,"This test is capped at four sandbox sessions");
 await db.query("alter table codlumi_private.execution_jobs drop constraint execution_generated_release_gate");
 for(const [label,files] of [["reference",project.artifact.referenceFiles],["starter",project.artifact.starterFiles]]){
  const {rows:[job]}=await db.query("insert into codlumi_private.execution_jobs(user_id,assessment_id,artifact_id,files) values($1,null,$2,$3) returning id",[project.user_id,id,JSON.stringify(files)]);
  await db.query("set local role codlumi_execution_worker");
  const result=await runOneJob({queue:createPostgresQueue(db),enabled:true,generatedEnabled:true,generatedObserve,executor:async()=>{throw new Error("Unexpected predefined execution");}});
  await db.query("reset role");
  assert.equal(result.status,"recorded");
  const {rows:[row]}=await db.query("select result,files from codlumi_private.execution_jobs where id=$1",[job.id]);
  assert.deepEqual(row.files,{});
  assert.equal(row.result.testsExecuted,true);
  if(label==="reference")assert.equal(row.result.correctness,100);
  else assert.ok(row.result.correctness>=0&&row.result.correctness<100);
  console.log(label+" score:",row.result.correctness);
 }
 console.log("Published assessment grading passed");
}finally{
 try{if(db){try{await db.query("rollback");}finally{db.release();}}}finally{await pool.end();}
}
