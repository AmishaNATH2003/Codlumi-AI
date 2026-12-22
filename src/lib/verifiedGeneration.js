import {authenticatedFetch} from "./authenticatedFetch";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function wait(ms,signal){
 return new Promise((resolve,reject)=>{
  if(signal.aborted){reject(signal.reason);return;}
  const abort=()=>{clearTimeout(timer);reject(signal.reason);};
  const timer=setTimeout(()=>{signal.removeEventListener("abort",abort);resolve();},ms);
  signal.addEventListener("abort",abort,{once:true});
 });
}
export async function generateVerifiedJava({difficulty,signal,onStatus=()=>{},jobId}){
 const deadline=AbortSignal.timeout(17*60*1000);
 const active=signal?AbortSignal.any([signal,deadline]):deadline;
 async function request(body){
  active.throwIfAborted();
  const response=await authenticatedFetch("/api/generated-assessment",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:active});
  if(!response.ok) throw new Error(response.status===429?"Generation limit reached. Try again later.":"Verified generation temporarily unavailable.");
  return response.json();
 }
 if(!jobId){
  const job=await request({action:"submit",difficulty});
  jobId=job.id;
 }
 if(typeof jobId!=="string"||!uuid.test(jobId)) throw new Error("Invalid generation job.");
 onStatus({status:"queued",jobId});
 while(true){
  await wait(15000,active);
  const job=await request({action:"status",id:jobId});
  if(job.id!==jobId||!["queued","running","completed","failed"].includes(job.status)) throw new Error("Invalid generation status.");
  onStatus({status:job.status,jobId});
  if(job.status==="failed") throw new Error("Assessment generation failed. Please try again later.");
  if(job.status==="completed"){
   if(typeof job.artifactId!=="string"||!uuid.test(job.artifactId)) throw new Error("Invalid assessment ID.");
   const assessment=await request({action:"read",id:job.artifactId});
   if(assessment.id!==job.artifactId||assessment.runtime!=="java21"||!assessment.files||!Array.isArray(assessment.tests)) throw new Error("Invalid verified assessment.");
   return assessment;
  }
 }
}
