import {createGeneratedJavaWorkflow} from "../server/generatedJavaWorkflow.mjs";
import {createGeneratedPublication} from "../server/generatedPublication.mjs";

export async function runOneGeneration({queue,generate,observe,enabled=false}){
 if(enabled!==true) return {status:"disabled"};
 if(typeof generate!=="function"||typeof observe!=="function") throw new Error("Trusted generation dependencies required");
 await queue.expire();
 const job=await queue.claim();
 if(!job) return {status:"idle"};
 const signal=AbortSignal.timeout(300000);
 let published=false;
 try {
  const repository={insert:async data=>{
   signal.throwIfAborted();
   const id=await queue.publish(job.id,job.lease_id,data);
   if(!id) throw new Error("Publication lease lost");
   published=true;
   return id;
  }};
  const publish=createGeneratedPublication({repository,observe:request=>{
   signal.throwIfAborted();
   return observe({...request,signal:AbortSignal.any([signal,request.signal])});
  }});
  const run=createGeneratedJavaWorkflow({generate,publish});
  await run({userId:job.user_id,difficulty:job.difficulty,signal});
  return {status:"completed"};
 } catch {
  if(published) return {status:"completed"};
  const accepted=await queue.fail(job.id,job.lease_id);
  return {status:accepted===true?"failed":"lease_lost"};
 }
}
