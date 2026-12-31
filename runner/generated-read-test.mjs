import pg from "pg";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createGeneratedArtifactRepository } from "../server/generatedArtifactRepository.mjs";
import { createGeneratedArtifactReader } from "../server/generatedArtifactReader.mjs";

const pool = new pg.Pool({host:"127.0.0.1",port:15432,user:"postgres",password:"local-test-only",database:"postgres",max:1});
const db = await pool.connect();
try {
  await db.query("begin");
  const owner = randomUUID(), other = randomUUID();
  await db.query("insert into auth.users(id) values ($1),($2)",[owner,other]);
  await db.query("set local role codlumi_artifact_publisher");
  const files = {"Main.java":"starter","Cart.java":"cart"};
  const tests = [{id:"total",description:"Cart total"}];
  const id = await createGeneratedArtifactRepository(db).insert({
    userId:owner,version:1,
    artifact:{runtime:"java21",starterFiles:files,referenceFiles:{"Main.java":"PRIVATE_REFERENCE"},tests},
    manifest:{entryClass:"Main",cases:[{id:"total",stdin:"PRIVATE_INPUT",expectedStdout:"PRIVATE_OUTPUT"}]},
    verification:{secret:"PRIVATE_EVIDENCE"}
  });
  await db.query("reset role");
  await db.query("set local role codlumi_artifact_reader");
  const read = createGeneratedArtifactReader(db);
  assert.deepEqual(await read(owner,id),{id,runtime:"java21",files,startingFile:"Main.java",tests});
  assert.equal(await read(other,id),null);
  assert.equal(await read(owner,randomUUID()),null);
  async function denied(sql,params=[]) {
    await db.query("savepoint permission_check");
    try { await assert.rejects(db.query(sql,params),e=>e.code==="42501"); }
    finally { await db.query("rollback to savepoint permission_check"); await db.query("release savepoint permission_check"); }
  }
  await denied("select artifact from codlumi_private.generated_artifacts");
  for(const role of ["anon","authenticated","codlumi_execution_submitter","codlumi_execution_worker","codlumi_artifact_publisher"]) {
    await db.query("reset role");
    await db.query("set local role "+role);
    await denied("select codlumi_private.read_generated_artifact($1::uuid,$2::uuid)",[owner,id]);
  }
  console.log("CODLUMI_GENERATED_READ_ISOLATION_PASSED");
} finally {
  try { await db.query("rollback"); } finally { db.release(); await pool.end(); }
}
