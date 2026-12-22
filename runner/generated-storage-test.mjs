import pg from "pg";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createGeneratedArtifactRepository } from "../server/generatedArtifactRepository.mjs";

const pool = new pg.Pool({host:"127.0.0.1",port:15432,user:"postgres",password:"local-test-only",database:"postgres",max:1});
const db = await pool.connect();
try {
  await db.query("begin");
  const userId = randomUUID();
  await db.query("insert into auth.users(id) values ($1)",[userId]);
  await db.query("set local role codlumi_artifact_publisher");
  const repo = createGeneratedArtifactRepository(db);
  const id = await repo.insert({userId,version:1,artifact:{referenceFiles:{secret:"fixture"}},manifest:{cases:[]},verification:{}});
  assert.equal(typeof id,"string");
  async function denied(sql, params=[]) {
    await db.query("savepoint permission_check");
    try {
      await assert.rejects(db.query(sql,params), error=>error.code==="42501");
    } finally {
      await db.query("rollback to savepoint permission_check");
      await db.query("release savepoint permission_check");
    }
  }
  await denied("select artifact from codlumi_private.generated_artifacts where id=$1",[id]);
  await denied("select manifest from codlumi_private.generated_artifacts where id=$1",[id]);
  await denied("update codlumi_private.generated_artifacts set verification='{}' where id=$1",[id]);
  await denied("delete from codlumi_private.generated_artifacts where id=$1",[id]);
  for (const role of ["anon","authenticated","codlumi_execution_submitter","codlumi_execution_worker"]) {
    await db.query("reset role");
    await db.query("set local role "+role);
    await denied("select id from codlumi_private.generated_artifacts where id=$1",[id]);
  }
  console.log("CODLUMI_GENERATED_STORAGE_ISOLATION_PASSED");
} finally {
  try { await db.query("rollback"); } finally { db.release(); await pool.end(); }
}
