import test from "node:test";
import assert from "node:assert/strict";
import {EventEmitter} from "node:events";
import {startGenerationWorker,generationWorkerConfig} from "../runner/startGenerationWorker.mjs";

const env={GENERATION_WORKER_ENABLED:"true",GENERATION_WORKER_DATABASE_URL:"postgres://codlumi_generation_worker_login:test@localhost/db",GEMINI_API_KEY:"test"};
const transport=async()=>{throw new Error("Unexpected runtime call");};
const fetchImpl=async()=>{throw new Error("Unexpected provider call");};
function fixture(query){
 const host=new EventEmitter();
 let closed=false;
 class Pool extends EventEmitter{
  async query(sql){return query(sql);}
  async end(){closed=true;}
 }
 return {host,Pool,closed:()=>closed};
}
const identity={rows:[{role:"codlumi_generation_worker_login",worker:true}]};
test("generation service disabled without dependencies",async()=>{
 assert.deepEqual(await startGenerationWorker({env:{}}),{status:"disabled"});
});
test("generation database requires dedicated TLS login",()=>{
 const config=generationWorkerConfig(env);
 assert.equal(config.ssl.rejectUnauthorized,true);
 assert.equal(config.max,1);
 for(const url of ["postgres://postgres:test@localhost/db",env.GENERATION_WORKER_DATABASE_URL+"?sslmode=disable","invalid"]){
  assert.throws(()=>generationWorkerConfig({...env,GENERATION_WORKER_DATABASE_URL:url}));
 }
});
test("wrong identity closes pool and removes listeners",async()=>{
 const f=fixture(async()=>({rows:[{role:"postgres",worker:true}]}));
 await assert.rejects(startGenerationWorker({...f,env,transport,fetchImpl}),/Unexpected generation database identity/);
 assert.equal(f.closed(),true);
 assert.equal(f.host.listenerCount("SIGTERM"),0);
});
test("shutdown during startup prevents queue claims",async()=>{
 let calls=0;
 const f=fixture(async()=>{calls++;f.host.emit("SIGTERM");return identity;});
 assert.deepEqual(await startGenerationWorker({...f,env,transport,fetchImpl}),{status:"stopped"});
 assert.equal(calls,1);
 assert.equal(f.closed(),true);
});
test("idle queue polls with delay and stops cleanly",async()=>{
 const f=fixture(async sql=>sql.includes("current_user")?identity:{rows:[]});
 const events=[];
 await startGenerationWorker({...f,env,transport,fetchImpl,log:event=>events.push(event),wait:async delay=>{assert.equal(delay,2000);f.host.emit("SIGINT");}});
 assert.deepEqual(events,[{status:"idle"}]);
 assert.equal(f.closed(),true);
});
test("database errors back off and do not leak details",async()=>{
 const f=fixture(async sql=>{if(sql.includes("current_user"))return identity;throw new Error("private detail");});
 const events=[],delays=[];
 await startGenerationWorker({...f,env,transport,fetchImpl,log:event=>events.push(event),wait:async delay=>{delays.push(delay);if(delays.length===6)f.host.emit("SIGTERM");}});
 assert.deepEqual(delays,[2000,4000,8000,16000,30000,30000]);
 assert.deepEqual(events,delays.map(()=>({status:"queue_error"})));
 assert.equal(f.closed(),true);
});
