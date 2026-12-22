import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { createExecutionAdmission } from "../server/executionAdmission.mjs";
const pool=new Pool({host:"127.0.0.1",port:15432,user:"postgres",password:"local-test-only",database:"postgres",max:1,connectionTimeoutMillis:5000,statement_timeout:10000});
try {
 const c=await pool.connect();
 try {
  await c.query("begin");
  const owner=randomUUID(),other=randomUUID();
  await c.query("insert into auth.users(id) values ($1),($2)",[owner,other]);
  await c.query("set local role codlumi_execution_submitter");
  const admission=createExecutionAdmission(c);
  const job=await admission.submit(owner,{"UserService.java":"fixture","UserController.java":"fixture"});
  const status=await admission.status(owner,job.id);
  assert.equal(status.id,job.id);
  assert.equal(status.status,"queued");
  assert.deepEqual(Object.keys(status).sort(),["created_at","id","result","status"]);
  assert.equal(await admission.status(other,job.id),null);
  assert.equal(await admission.status(owner,randomUUID()),null);
  await c.query("savepoint permissions");
  await assert.rejects(c.query("select files from codlumi_private.execution_jobs"),/permission denied/);
  await c.query("rollback to savepoint permissions");
  await c.query("reset role");
  await c.query("set local role authenticated");
  await assert.rejects(c.query("select * from codlumi_private.execution_status($1,$2)",[owner,job.id]),/permission denied/);
  console.log("CODLUMI_STATUS_ISOLATION_PASSED");
 } finally {try{await c.query("rollback");}finally{c.release();}}
} finally {await pool.end();}
