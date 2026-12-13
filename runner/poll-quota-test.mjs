import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { createExecutionAdmission } from "../server/executionAdmission.mjs";
const pool=new Pool({host:"127.0.0.1",port:15432,user:"postgres",password:"local-test-only",database:"postgres",max:3,connectionTimeoutMillis:5000,statement_timeout:10000});
const users=[randomUUID(),randomUUID()];
const clients=[];
try {
 await pool.query("insert into auth.users(id) select unnest($1::uuid[])",[users]);
 for(let i=0;i<2;i++){
  const c=await pool.connect();clients.push(c);
  await c.query("set role codlumi_execution_submitter");
 }
 const adapters=clients.map(createExecutionAdmission);
 const batches=await Promise.all(adapters.map(async adapter=>{
  const results=[];
  for(let i=0;i<16;i++) results.push(await adapter.consumePoll(users[0]));
  return results;
 }));
 const results=batches.flat();
 assert.equal(results.filter(Boolean).length,30);
 assert.equal(await adapters[0].consumePoll(users[1]),true);
 assert.equal(await adapters[0].consumePoll(users[0]),false);
 await assert.rejects(clients[0].query("select * from codlumi_private.execution_poll_quota"),/permission denied/);
 await pool.query("update codlumi_private.execution_poll_quota set window_start=now()-interval '2 minutes' where user_id=$1",[users[0]]);
 assert.equal(await adapters[0].consumePoll(users[0]),true);
 const {rows}=await pool.query("select requests from codlumi_private.execution_poll_quota where user_id=$1",[users[0]]);
 assert.equal(rows[0].requests,1);
 console.log("CODLUMI_POLL_QUOTA_PASSED");
} finally {
 for(const c of clients)c.release(true);
 try{await pool.query("delete from auth.users where id=any($1::uuid[])",[users]);}finally{await pool.end();}
}
