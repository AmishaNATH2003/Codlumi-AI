import assert from "node:assert/strict";
import { Pool } from "pg";
import { createPostgresQueue } from "./postgresQueue.mjs";
import { runOneJob } from "./worker.mjs";

// Local disposable database only. Never point this test at production.
const pool = new Pool({host:"127.0.0.1",port:55432,user:"postgres",password:"local-test-only",database:"postgres",connectionTimeoutMillis:5000,statement_timeout:10000,max:1});
const client = await pool.connect().catch(async error=>{await pool.end();throw error;});
try {
  await client.query("begin");
  await client.query("insert into codlumi_private.execution_jobs(user_id,assessment_id,files) values ($1,1,$2)",["00000000-0000-0000-0000-000000000001",JSON.stringify({"UserService.java":"fixture","UserController.java":"fixture"})]);
  await client.query("set local role codlumi_execution_worker");
  const queue=createPostgresQueue(client);
  const result=await runOneJob({queue,enabled:true,executor:async()=>({tests:["zeroRejected","negativeRejected","existingUser","missingUser"].map(id=>({id,status:"passed"}))})});
  assert.equal(result.status,"recorded");
  const {rows}=await client.query("select result,files from codlumi_private.execution_jobs where result->>'correctness'='100'");
  assert.equal(rows.length,1);
  assert.equal(rows[0].result.testsExecuted,true);
  assert.deepEqual(rows[0].files,{});
  assert.equal(await queue.claim(),null);
  console.log("CODLUMI_WORKER_DATABASE_INTEGRATION_PASSED");
} finally {
  try {await client.query("rollback");} finally {client.release();await pool.end();}
}
