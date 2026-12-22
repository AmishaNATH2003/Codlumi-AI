import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { startWorker } from "../runner/startWorker.mjs";
const env={EXECUTION_WORKER_ENABLED:"true",WORKER_DATABASE_URL:"postgresql://codlumi_worker_login:example@db.example.com/postgres"};
test("disabled startup needs no dependencies",async()=>{
 assert.deepEqual(await startWorker({env:{}}),{status:"disabled"});
});
test("enabled startup requires trusted dependencies",async()=>{
 await assert.rejects(startWorker({env}),/Trusted worker dependencies/);
});
test("wrong database identity closes pool and removes signal listeners",async()=>{
 const host=new EventEmitter();
 let closed=false;
 class Pool extends EventEmitter {
  async query(){return {rows:[{role:"postgres",worker:true}]};}
  async end(){closed=true;}
 }
 await assert.rejects(startWorker({Pool,executor:async()=>{},env,host}),/Unexpected database identity/);
 assert.equal(closed,true);
 assert.equal(host.listenerCount("SIGTERM"),0);
});
test("shutdown during startup prevents claims and closes pool",async()=>{
 const host=new EventEmitter();
 let queries=0,closed=false;
 class Pool extends EventEmitter {
  async query(){queries++;host.emit("SIGTERM");return {rows:[{role:"codlumi_worker_login",worker:true}]};}
  async end(){closed=true;}
 }
 assert.deepEqual(await startWorker({Pool,executor:async()=>{},env,host}),{status:"stopped"});
 assert.equal(queries,1);
 assert.equal(closed,true);
 assert.equal(host.listenerCount("SIGINT"),0);
});
