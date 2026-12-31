import {runtimeDeadlines} from "./runtimeDeadlines.mjs";

// Client boundary only: the remote service must enforce isolation and termination.
export function createRuntimeTransport({endpoint,token,fetchImpl=fetch, deadlineProfile="standard"}={}){
 const limits=runtimeDeadlines(deadlineProfile);
 let url;
 try{url=new URL(endpoint);}catch{throw new Error("Runtime endpoint required");}
 if(url.protocol!=="https:"||url.username||url.password||url.search||url.hash) throw new Error("Invalid runtime endpoint");
 if(typeof token!=="string"||token.length<32||token.length>4096||!/^[A-Za-z0-9._~-]+$/.test(token)) throw new Error("Runtime credential required");
 return async function transport({files,entryClass,stdin,signal,includeDiagnostics=false}){
  if(!files||typeof files!=="object"||Array.isArray(files)) throw new Error("Invalid runtime files");
  const names=Object.keys(files);
  if(names.length<2||names.length>3||names.some(n=>!/^[A-Z][A-Za-z0-9_]{0,79}\.java$/.test(n)||typeof files[n]!=="string"||files[n].length>12000)) throw new Error("Invalid runtime files");
  if(typeof entryClass!=="string"||!names.includes(entryClass+".java")||typeof stdin!=="string"||stdin.length>4096) throw new Error("Invalid runtime input");
  const deadline=AbortSignal.timeout(limits.transportMs);
  const combined=signal?AbortSignal.any([signal,deadline]):deadline;
  combined.throwIfAborted();
  const response=await fetchImpl(url.href,{method:"POST",redirect:"error",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},body:JSON.stringify({protocol:"console-v1",files,entryClass,stdin,...(includeDiagnostics === true ? {includeDiagnostics:true} : {})}),signal:combined});
  if(!response.ok||!response.body) throw new Error("Runtime unavailable");
  const reader=response.body.getReader();
  const decoder=new TextDecoder("utf-8",{fatal:true});
  let raw="",bytes=0;
  try{
   while(true){
    const {done,value}=await reader.read();
    if(done)break;
    bytes+=value.byteLength;
    if(bytes>65536)throw new Error("Runtime response too large");
    raw+=decoder.decode(value,{stream:true});
   }
   raw+=decoder.decode();
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  combined.throwIfAborted();
  return JSON.parse(raw);
 };
}
