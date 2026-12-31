import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { createPostgresQueue } from "./postgresQueue.mjs";
import { runOneJob } from "./worker.mjs";
import { challenges } from "../src/data/challenges.js";

// Trusted local fixtures only. Never expose this executor to user submissions.
const names = ["UserService.java", "UserController.java"];
const reference = Object.fromEntries(names.map(name => [name, readFileSync(new URL("./java-rest/src/main/java/" + name, import.meta.url), "utf8")]));
const broken = Object.fromEntries(names.map(name => [name, challenges[1].files[name]]));
const pool = new Pool({host:"127.0.0.1",port:15432,user:"postgres",password:"local-test-only",database:"postgres",connectionTimeoutMillis:5000,statement_timeout:10000,max:1});
try {
  const client = await pool.connect();
  try {
    await client.query("begin");
    for (const [variant, files, expected] of [["reference",reference,100],["broken",broken,0]]) {
      const {rows:[job]} = await client.query("insert into codlumi_private.execution_jobs(user_id,assessment_id,files) values ($1,1,$2) returning id",["00000000-0000-0000-0000-000000000001",JSON.stringify(files)]);
      await client.query("set local role codlumi_execution_worker");
      const queue = createPostgresQueue(client);
      let invoked = false;
      const result = await runOneJob({queue,enabled:true,executor:async ({files:submitted,signal}) => {
        assert.deepEqual(submitted,files);
        invoked = true;
        assert.equal(signal.aborted,false);
        const run = spawnSync(process.execPath,[fileURLToPath(new URL("./verify-fixtures.mjs",import.meta.url)),variant],{encoding:"utf8",timeout:110000,maxBuffer:2097152});
        assert.ifError(run.error);
        assert.equal(run.status,0,run.stderr);
        assert.match(run.stdout,/CODLUMI_FIXTURE_VERIFICATION_PASSED/);
        const reports = run.stdout.split(/\r?\n/).filter(line => line.startsWith('{"variant":')).map(line => JSON.parse(line));
        assert.equal(reports.length,1);
        assert.equal(reports[0].variant,variant);
        return {tests:reports[0].tests};
      }});
      assert.equal(invoked,true);
      assert.equal(result.status,"recorded");
      const {rows:[stored]} = await client.query("select result,files from codlumi_private.execution_jobs where id=$1",[job.id]);
      assert.equal(stored.result.correctness,expected);
      assert.equal(stored.result.testsExecuted,true);
      assert.deepEqual(stored.files,{});
      await client.query("reset role");
      console.log(variant + ": live fixture result persisted, score=" + expected);
    }
    console.log("CODLUMI_COMPILER_PIPELINE_PASSED");
  } finally {
    try { await client.query("rollback"); } finally { client.release(); }
  }
} finally { await pool.end(); }
