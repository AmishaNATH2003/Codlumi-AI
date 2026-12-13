import test from "node:test";
import assert from "node:assert/strict";
import { databaseConfig } from "../runner/databaseConfig.mjs";
const url = "postgresql://codlumi_worker_login:example@db.example.com/postgres";
test("requires verified TLS and bounded connections",()=>{
 const c=databaseConfig({WORKER_DATABASE_URL:url});
 assert.equal(c.ssl.rejectUnauthorized,true);
 assert.equal(c.max,1);
 assert.equal(c.connectionTimeoutMillis,5000);
});
test("rejects missing credentials and privileged login",()=>{
 for(const value of [undefined,"postgresql://postgres:example@db.example.com/postgres","postgresql://codlumi_worker_login@db.example.com/postgres"]) {
  assert.throws(()=>databaseConfig({WORKER_DATABASE_URL:value}));
 }
});
test("rejects URL options that could override TLS",()=>{
 assert.throws(()=>databaseConfig({WORKER_DATABASE_URL:url+"?sslmode=disable"}));
});
