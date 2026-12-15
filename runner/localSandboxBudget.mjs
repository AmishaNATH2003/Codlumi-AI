import {mkdir,open} from "node:fs/promises";
import {join,isAbsolute} from "node:path";

// Single-machine development budget. Never reset or delete reservations automatically.
export function createLocalSandboxBudget({directory,maxSessions=0,dailySessions=0,now=()=>new Date()}={}){
 if(typeof directory!=="string"||!isAbsolute(directory)||!Number.isSafeInteger(maxSessions)||maxSessions<0||maxSessions>10000||!Number.isSafeInteger(dailySessions)||dailySessions<0||dailySessions>maxSessions)throw new Error("Invalid sandbox budget");
 return async function reserve(){
  const day=now().toISOString().slice(0,10);
  await mkdir(directory,{recursive:true,mode:0o700});
  async function claim(prefix,limit){
   for(let i=0;i<limit;i++){
    let handle;
    try{handle=await open(join(directory,prefix+"-"+i),"wx",0o600);}
    catch(error){if(error.code==="EEXIST")continue;throw error;}
    try{await handle.sync();}finally{await handle.close();}
    return;
   }
   throw new Error("Sandbox budget exhausted");
  }
  // Conservative accounting: a failed total reservation still consumes a daily slot.
  await claim(day,dailySessions);
  await claim("total",maxSessions);
 };
}
