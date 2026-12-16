import pg from "pg";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
const pool=new pg.Pool({host:"127.0.0.1",port:15432,user:"postgres",password:"local-test-only",database:"postgres",max:1});
const db=await pool.connect();
try {
 await db.query("begin");
 const owner=randomUUID(),other=randomUUID(),artifact=randomUUID();
 const files={"Main.java":"source","Cart.java":"source"};
 const manifest={protocol:"console-v1",entryClass:"Main",cases:[{id:"first",stdin:"1",expectedStdout:"2"},{id:"second",stdin:"2",expectedStdout:"4"}]};
 await db.query("insert into auth.users(id) values ($1),($2)",[owner,other]);
 await db.query("insert into codlumi_private.generated_artifacts(id,user_id,version,artifact,manifest,verification) values($1,$2,1,$3,$4,'{}')",[artifact,owner,JSON.stringify({starterFiles:files}),JSON.stringify(manifest)]);
 async function rejects(sql,args,check){
  await db.query("savepoint expected_failure");
  try {await assert.rejects(db.query(sql,args),check);}
  finally {await db.query("rollback to savepoint expected_failure");await db.query("release savepoint expected_failure");}
 }
 const admit="select codlumi_private.admit_generated_execution($1,$2,$3) as id";
 await rejects(admit,[owner,artifact,JSON.stringify(files)],e=>e.code==="23514");
 // Transactional test-only gate removal: always rolled back.
 await db.query("alter table codlumi_private.execution_jobs drop constraint execution_generated_release_gate");
 await db.query("grant execute on function codlumi_private.admit_generated_execution(uuid,uuid,jsonb) to codlumi_execution_submitter");
 await db.query("grant execute on function codlumi_private.read_generated_grading_manifest(uuid,uuid) to codlumi_execution_worker");
 await db.query("set local role codlumi_execution_submitter");
 await rejects(admit,[other,artifact,JSON.stringify(files)],/Assessment not found/);
 await rejects(admit,[owner,artifact,JSON.stringify({"Main.java":"source"})],/Invalid submission/);
 const {rows:[{id}]}=await db.query(admit,[owner,artifact,JSON.stringify(files)]);
 await rejects(admit,[owner,artifact,JSON.stringify(files)],/Active execution exists/);
 await rejects("select codlumi_private.admit_execution($1,$2)",[owner,JSON.stringify({"UserService.java":"source","UserController.java":"source"})],/Active execution exists/);
 await rejects("select codlumi_private.read_generated_grading_manifest($1,$2)",[id,randomUUID()],e=>e.code==="42501");
 await db.query("reset role");
 const lease=randomUUID();
 await db.query("set local role codlumi_execution_worker");
 const read=async l=>(await db.query("select codlumi_private.read_generated_grading_manifest($1,$2) as manifest",[id,l])).rows[0].manifest;
 assert.equal(await read(lease),null);
 await db.query("reset role");
 await db.query("update codlumi_private.execution_jobs set status='running',lease_id=$2,lease_until=clock_timestamp()+interval '60 seconds' where id=$1",[id,lease]);
 await db.query("set local role codlumi_execution_worker");
 assert.deepEqual(await read(lease),manifest);
 assert.equal(await read(randomUUID()),null);
 await rejects("select manifest from codlumi_private.generated_artifacts",[],e=>e.code==="42501");
 await db.query("reset role");
 await db.query("update codlumi_private.execution_jobs set lease_until=clock_timestamp()-interval '1 second' where id=$1",[id]);
 await db.query("set local role codlumi_execution_worker");
 assert.equal(await read(lease),null);
 await db.query("rollback");
 console.log("CODLUMI_GENERATED_QUEUE_ISOLATION_PASSED");
} finally {try{await db.query("rollback");}finally{db.release();await pool.end();}}
