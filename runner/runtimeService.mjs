import {timingSafeEqual} from "node:crypto";
import {runtimeDeadlines} from "./runtimeDeadlines.mjs";

export function createRuntimeService({token,execute,enabled=false, deadlineProfile="standard"}={}){
 const limits=runtimeDeadlines(deadlineProfile);
 if(typeof token!=="string"||!/^[A-Za-z0-9._~-]{32,4096}$/.test(token)) throw new Error("Invalid runtime credential");
 if(typeof execute!=="function") throw new Error("Runtime backend required");
 const credential=Buffer.from("Bearer "+token);
 let busy=false;
 const reply=(status,data)=>({status,body:data});
 return async function handle({method,authorization,body,signal}={}){
  if(!enabled)return reply(503,{error:"Runtime unavailable"});
  if(method!=="POST")return reply(405,{error:"Method not allowed"});
  const supplied=Buffer.from(typeof authorization==="string"&&authorization.length<=4103?authorization:"");
  if(supplied.length!==credential.length||!timingSafeEqual(supplied,credential))return reply(401,{error:"Unauthorized"});
  if(typeof body!=="string"||Buffer.byteLength(body)>100000)return reply(400,{error:"Invalid request"});
  let request;
  try{request=JSON.parse(body);}catch{return reply(400,{error:"Invalid request"});}
  const {protocol,files,entryClass,stdin,includeDiagnostics=false}=request??{};
  if(typeof includeDiagnostics!=="boolean")return reply(400,{error:"Invalid request"});
  if(protocol!=="console-v1"||!files||typeof files!=="object"||Array.isArray(files)||typeof entryClass!=="string"||!/^[A-Z][A-Za-z0-9_]{0,79}$/.test(entryClass)||typeof stdin!=="string"||stdin.length>4096)return reply(400,{error:"Invalid request"});
  const names=Object.keys(files);
  if(names.length<2||names.length>3||!names.includes(entryClass+".java")||names.some(name=>!/^[A-Z][A-Za-z0-9_]{0,79}\.java$/.test(name)||typeof files[name]!=="string"||files[name].length>12000))return reply(400,{error:"Invalid project"});
  if(busy)return reply(503,{error:"Runtime busy"});
  if(signal?.aborted)return reply(503,{error:"Runtime unavailable"});
  busy=true;
  try{
   const deadline=AbortSignal.timeout(limits.serviceMs);
   const result=await execute({files,entryClass,stdin,...(includeDiagnostics?{includeDiagnostics:true}:{}),signal:signal?AbortSignal.any([signal,deadline]):deadline});
   if(deadline.aborted||signal?.aborted)throw new Error("Cancelled");
   if(!result||typeof result.stdout!=="string"||result.stdout.length>8192||!Number.isInteger(result.exitCode)||["timedOut","compileError","outputLimitExceeded"].some(key=>typeof result[key]!=="boolean"))throw new Error("Invalid result");
   if(includeDiagnostics && (typeof result.stderr!=="string"||Buffer.byteLength(result.stderr)>8192||Buffer.byteLength(result.stdout)>8192))throw new Error("Invalid console result");
   return reply(200,{...(includeDiagnostics?{stderr:result.stderr}:{}),stdout:result.stdout,exitCode:result.exitCode,timedOut:result.timedOut,compileError:result.compileError,outputLimitExceeded:result.outputLimitExceeded});
  }catch{return reply(503,{error:"Runtime unavailable"});}
  finally{busy=false;}
 };
}
