import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
const pool=new Pool({host:"127.0.0.1",port:15432,user:"postgres",password:"local-test-only",database:"postgres",max:3,connectionTimeoutMillis:5000,statement_timeout:10000});
const users=Array.from({length:21},()=>randomUUID());
const files=JSON.stringify({"UserService.java":"fixture","UserController.java":"fixture"});
const clients=[];
try {
  await pool.query("insert into auth.users(id) select unnest($1::uuid[])",[users]);
  for(let i=0;i<2;i++){
    const c=await pool.connect();clients.push(c);
    await c.query("set role codlumi_execution_submitter");
  }
  const admit=(c,user,source=files)=>c.query("select codlumi_private.admit_execution($1,$2::jsonb) as id",[user,source]);
  await assert.rejects(clients[0].query("select * from codlumi_private.execution_jobs"),/permission denied/);
  await assert.rejects(admit(clients[0],users[0],"{}"),/Invalid submission/);
  const attempts=await Promise.allSettled(clients.map(c=>admit(c,users[0])));
  assert.equal(attempts.filter(x=>x.status==="fulfilled").length,1);
  assert.match(attempts.find(x=>x.status==="rejected").reason.message,/Active execution exists/);
  for(let i=0;i<2;i++){
    await pool.query("update codlumi_private.execution_jobs set status='failed',files='{}' where user_id=$1",[users[0]]);
    await admit(clients[0],users[0]);
  }
  await pool.query("update codlumi_private.execution_jobs set status='failed',files='{}' where user_id=$1",[users[0]]);
  await assert.rejects(admit(clients[0],users[0]),/Submission limit reached/);
  for(const user of users.slice(1,20)) await admit(clients[0],user);
  // Two distinct eligible users compete for the last available slot.
  await pool.query("update codlumi_private.execution_jobs set created_at=now()-interval '2 minutes' where user_id=$1",[users[0]]);
  const capacity=await Promise.allSettled([admit(clients[0],users[0]),admit(clients[1],users[20])]);
  assert.equal(capacity.filter(x=>x.status==="fulfilled").length,1);
  assert.match(capacity.find(x=>x.status==="rejected").reason.message,/Queue capacity reached/);
  const {rows}=await pool.query("select count(*)::int as count from codlumi_private.execution_jobs where status in ('queued','running')");
  assert.equal(rows[0].count,20);
  console.log("CODLUMI_ADMISSION_TEST_PASSED");
} finally {
  for(const c of clients)c.release(true);
  try{await pool.query("delete from auth.users where id=any($1::uuid[])",[users]);}finally{await pool.end();}
}
