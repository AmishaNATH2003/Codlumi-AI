import {createGeneratedJavaWorkflow} from "../server/generatedJavaWorkflow.mjs";
import {createGeneratedPublication} from "../server/generatedPublication.mjs";

export async function runOneGeneration({queue,generate,observe,enabled=false,onDiagnostic=()=>{}}){
 if(enabled!==true) return {status:"disabled"};
 if(typeof generate!=="function"||typeof observe!=="function") throw new Error("Trusted generation dependencies required");
 await queue.expire();
 const job=await queue.claim();
 if(!job) return {status:"idle"};
 const signal=AbortSignal.timeout(300000);
 let published=false;
 let stage="generation";
 try {
  const repository={insert:async data=>{
   stage="publication";
   signal.throwIfAborted();
   const id=await queue.publish(job.id,job.lease_id,data);
   if(!id) throw new Error("Publication lease lost");
   published=true;
   return id;
  }};
  const publish=createGeneratedPublication({repository,observe:request=>{
   stage="verification";
   signal.throwIfAborted();
   return observe({...request,signal:AbortSignal.any([signal,request.signal])});
  }});
  const run=createGeneratedJavaWorkflow({generate:async request=>{
   const output=await generate(request);
   stage="validation";
   return output;
  },publish});
  await run({userId:job.user_id,difficulty:job.difficulty,signal});
  return {status:"completed"};
 } catch(error) {
  const status=stage==="generation"? /^Generation provider unavailable \(HTTP (\d{3})\)$/.exec(error?.message??"")?.[1]:undefined;
  try{onDiagnostic({stage, ...(status?{providerStatus:Number(status)}:{})});}catch{/* diagnostics must not prevent queue cleanup */}
  if(published) return {status:"completed"};
  const accepted=await queue.fail(job.id,job.lease_id);
  return {status:accepted===true?"failed":"lease_lost"};
 }
}
