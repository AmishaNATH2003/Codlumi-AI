import {setTimeout as sleep} from "node:timers/promises";
import {createGenerationQueue} from "./generationQueue.mjs";
import {runOneGeneration} from "./generationWorker.mjs";
import {createIsolatedObserver} from "./isolatedObserver.mjs";
import {createGeneratedGemini} from "../server/generatedGemini.mjs";

export function generationWorkerConfig(env){
 const raw=env.GENERATION_WORKER_DATABASE_URL;
 let url;
 try{url=new URL(raw);}catch{throw new Error("Invalid generation worker database URL");}
 if(!["postgres:","postgresql:"].includes(url.protocol)||!url.hostname||!url.password||!url.pathname.slice(1)||url.search||url.hash||decodeURIComponent(url.username)!=="codlumi_generation_worker_login") throw new Error("Dedicated generation worker login required");
 return {connectionString:raw,ssl:{rejectUnauthorized:true,...(env.GENERATION_WORKER_DATABASE_CA?{ca:env.GENERATION_WORKER_DATABASE_CA}:{})},max:1,connectionTimeoutMillis:5000,idleTimeoutMillis:10000,statement_timeout:10000,query_timeout:12000,application_name:"codlumi-generation-worker"};
}

export async function startGenerationWorker({Pool,transport,deadlineProfile="standard",env=process.env,host=process,log=console.log,wait=sleep,fetchImpl=fetch}={}){
 if(env.GENERATION_WORKER_ENABLED!=="true") return {status:"disabled"};
 if(typeof Pool!=="function") throw new Error("Trusted database dependency required");
 const observe=createIsolatedObserver({transport,deadlineProfile});
 const generate=createGeneratedGemini({apiKey:env.GEMINI_API_KEY,fetchImpl});
 const pool=new Pool(generationWorkerConfig(env));
 const controller=new AbortController();
 const stop=()=>controller.abort();
 const poolError=()=>log({status:"database_connection_error"});
 pool.on("error",poolError);
 host.once("SIGINT",stop);
 host.once("SIGTERM",stop);
 try{
  const {rows}=await pool.query("select current_user as role, pg_has_role(current_user, 'codlumi_generation_worker', 'USAGE') as worker");
  if(rows.length!==1||rows[0].role!=="codlumi_generation_worker_login"||rows[0].worker!==true) throw new Error("Unexpected generation database identity");
  const queue=createGenerationQueue(pool);
  let failures=0;
  while(!controller.signal.aborted){
   let delay;
   try{
    const result=await runOneGeneration({queue,generate,observe,enabled:true,onDiagnostic:diagnostic=>log({status:"generation_diagnostic",...diagnostic})});
    failures=0;
    log({status:result.status});
    delay=result.status==="idle"?2000:250;
   }catch{
    failures=Math.min(failures+1,6);
    delay=Math.min(30000,1000*2**failures);
    log({status:"queue_error"});
   }
   if(controller.signal.aborted) break;
   try{await wait(delay,undefined,{signal:controller.signal});}
   catch(error){if(!controller.signal.aborted||error.name!=="AbortError") throw error;}
  }
  return {status:"stopped"};
 }finally{
  host.removeListener("SIGINT",stop);
  host.removeListener("SIGTERM",stop);
  try{await pool.end();}finally{pool.removeListener("error",poolError);}
 }
}
