// Disposable local database only. All grants, gate changes and rows roll back.
import pg from "pg";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
assert.equal(process.env.CONSOLE_ADMISSION_LOCAL_TEST,"1","Explicit disposable database test opt-in required");
const pool=new pg.Pool({host:"127.0.0.1",port:15432,user:"postgres",password:"local-test-only",database:"postgres",max:1,connectionTimeoutMillis:5000,statement_timeout:10000});
const db=await pool.connect();
try {
 await db.query("begin");
 await db.query("lock table codlumi_private.execution_jobs in exclusive mode");
 const {rows:[pending]}=await db.query("select count(*)::int as count from codlumi_private.execution_jobs where status in ('queued','running')");
 assert.equal(pending.count,0,"Use an idle disposable database");
 const owner=randomUUID(), other=randomUUID(), artifact=randomUUID();
 const files={"Main.java":"class Main {}","Cart.java":"class Cart {}"};
 const manifest={protocol:"console-v1",entryClass:"Main",cases:[{id:"first",stdin:"hidden1",expectedStdout:"2"},{id:"second",stdin:"hidden2",expectedStdout:"4"}]};
 await db.query("insert into auth.users(id) values($1),($2)",[owner,other]);
 await db.query("insert into codlumi_private.generated_artifacts(id,user_id,version,artifact,manifest,verification) values($1,$2,1,$3,$4,'{}')",[artifact,owner,JSON.stringify({starterFiles:files,runtime:"java21"}),JSON.stringify(manifest)]);
 async function rejects(sql,args,check) {
  await db.query("savepoint expected_failure");
  try { await assert.rejects(db.query(sql,args),check); }
  finally { await db.query("rollback to savepoint expected_failure"); await db.query("release savepoint expected_failure"); }
 }
 const call="select codlumi_private.admit_generated_console($1,$2,$3,$4) as id";
 const args=[owner,artifact,JSON.stringify(files),"user input"];
 await db.query("set local role codlumi_execution_submitter");
 await rejects(call,args,error=>error.code==="42501");
 await db.query("reset role");
 await rejects(call,args,error=>error.code==="23514");
 // Rollback-only testing: both constraints remain in the real schema.
 await db.query("alter table codlumi_private.execution_jobs drop constraint execution_generated_release_gate");
 await db.query("alter table codlumi_private.execution_jobs drop constraint execution_console_release_gate");
 await db.query("grant execute on function codlumi_private.admit_generated_console(uuid,uuid,jsonb,text) to codlumi_execution_submitter");
 await db.query("set local role codlumi_execution_submitter");
 await rejects(call,[other,...args.slice(1)],/Assessment not found/);
 await rejects(call,[...args.slice(0,3),"x".repeat(4097)],/Invalid submission/);
 await rejects(call,[owner,artifact,JSON.stringify({"Main.java":"changed"}),"input"],/Invalid submission/);
 const {rows:[{id}]}=await db.query(call,args);
 await rejects(call,args,/Active execution exists/);
 await db.query("reset role");
 const lease=randomUUID();
 await db.query("update codlumi_private.execution_jobs set status='running',lease_id=$2,lease_until=clock_timestamp()+interval '60 seconds' where id=$1",[id,lease]);
 await db.query("set local role codlumi_execution_worker");
 const output={kind:"console",stdout:"ok",stderr:"",outcome:"exited",exitCode:0,testsExecuted:false};
 const finish=async l=>(await db.query("select codlumi_private.finish_execution_job($1,$2,$3) as ok",[id,l,JSON.stringify(output)])).rows[0].ok;
 assert.equal(await finish(randomUUID()),false);
 assert.equal(await finish(lease),true);
 await db.query("reset role");
 const {rows:[row]}=await db.query("select files,stdin,result from codlumi_private.execution_jobs where id=$1",[id]);
 assert.deepEqual(row.files,{});
 assert.equal(row.stdin,"");
 assert.deepEqual(row.result,output);
 await db.query("set local role codlumi_execution_submitter");
 const status=async user=>(await db.query("select * from codlumi_private.execution_status($1,$2)",[user,id])).rows;
 assert.equal((await status(other)).length,0);
 assert.deepEqual((await status(owner))[0].result,output);
 await db.query("reset role");
 await db.query("rollback");
 console.log("CODLUMI_CONSOLE_ADMISSION_PASSED");
} finally { try {await db.query("rollback");} finally {db.release();await pool.end();} }
