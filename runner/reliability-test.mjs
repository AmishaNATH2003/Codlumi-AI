import assert from "node:assert/strict";
import { Pool } from "pg";
import { createPostgresQueue } from "./postgresQueue.mjs";
const pool=new Pool({host:"127.0.0.1",port:15432,user:"postgres",password:"local-test-only",database:"postgres",max:3,connectionTimeoutMillis:5000,statement_timeout:10000});
const user="00000000-0000-0000-0000-000000000002";
let created=false;
const clients=[];
try {
  await pool.query("insert into auth.users(id) values ($1)",[user]);
  created=true;
  const {rows:[job]}=await pool.query("insert into codlumi_private.execution_jobs(user_id,assessment_id,files) values ($1,1,$2) returning id",[user,JSON.stringify({"UserService.java":"fixture"})]);
  for(let i=0;i<2;i++){
    const c=await pool.connect();clients.push(c);
    await c.query("set role codlumi_execution_worker");
  }
  const queues=clients.map(createPostgresQueue);
  const claims=await Promise.all(queues.map(q=>q.claim()));
  assert.equal(claims.filter(Boolean).length,1);
  const claimed=claims.find(Boolean);
  assert.equal(claimed.id,job.id);
  await pool.query("update codlumi_private.execution_jobs set lease_until=now()-interval '1 second' where id=$1",[job.id]);
  assert.equal(await queues[0].finish(job.id,claimed.lease_id,{}),false);
  await queues[1].expire();
  const {rows:[expired]}=await pool.query("select status,files,lease_id from codlumi_private.execution_jobs where id=$1",[job.id]);
  assert.deepEqual(expired,{status:"failed",files:{},lease_id:null});
  assert.equal(await queues[0].finish(job.id,claimed.lease_id,{}),false);
  assert.equal(await queues[1].claim(),null);
  const {rows:[stale]}=await pool.query("insert into codlumi_private.execution_jobs(user_id,assessment_id,files,created_at) values ($1,1,'{}',now()-interval '6 minutes') returning id",[user]);
  assert.equal(await queues[0].claim(),null);
  await queues[0].expire();
  const {rows:[terminal]}=await pool.query("select status from codlumi_private.execution_jobs where id=$1",[stale.id]);
  assert.equal(terminal.status,"failed");
  console.log("CODLUMI_QUEUE_RELIABILITY_PASSED");
} finally {
  for(const c of clients){try{await c.query("reset role");}finally{c.release(true);}}
  try{if(created)await pool.query("delete from auth.users where id=$1",[user]);}finally{await pool.end();}
}
