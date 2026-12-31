import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function runDocker(args,{input="",timeout=10000,signal,maxBuffer=8192}={}){
  return new Promise((resolve,reject)=>{
    const child=spawn("docker",args,{stdio:["pipe","pipe","pipe"],windowsHide:true});
    const buffers={stdout:[],stderr:[]}, sizes={stdout:0,stderr:0};
    let timedOut=false,outputLimitExceeded=false,aborted=false;
    const stop=()=>child.kill("SIGKILL");
    const abort=()=>{aborted=true;stop();};
    const timer=setTimeout(()=>{timedOut=true;stop();},timeout);
    signal?.addEventListener("abort",abort,{once:true});
    if(signal?.aborted) abort();
    for(const key of ["stdout","stderr"]) child[key].on("data",chunk=>{
      const remaining=Math.max(0,maxBuffer-sizes[key]);
      if(remaining) buffers[key].push(chunk.subarray(0,remaining));
      sizes[key]+=chunk.length;
      if(sizes[key]>maxBuffer){outputLimitExceeded=true;stop();}
    });
    child.stdin.on("error",()=>{});
    child.stdin.end(input);
    let error;
    child.on("error",err=>{error=err;});
    child.once("close",status=>{
      clearTimeout(timer);
      signal?.removeEventListener("abort",abort);
      if(error) return reject(error);
      if(aborted) return reject(new Error("Execution cancelled"));
      resolve({status,timedOut,outputLimitExceeded,stdout:Buffer.concat(buffers.stdout).toString("utf8"),stderr:Buffer.concat(buffers.stderr).toString("utf8")});
    });
  });
}

// Only explicitly trusted, developer-supplied fixture sources. Not a production sandbox.
export function createLocalConsoleFixtureAdapter({trustedProjects}){
  if(!Array.isArray(trustedProjects)||!trustedProjects.length) throw new Error("Trusted fixtures required");
  const signature=files=>JSON.stringify(Object.entries(files).sort(([a],[b])=>a.localeCompare(b)));
  const allowed=new Set(trustedProjects.map(signature));
  return async function execute({files,entryClass,stdin,signal}){
    signal?.throwIfAborted();
    const names=Object.keys(files);
    if(names.length<2||names.length>3||!names.includes(entryClass+".java")||
      !/^[A-Z][A-Za-z0-9_]{0,79}$/.test(entryClass)||
      names.some(n=>!/^[A-Z][A-Za-z0-9_]{0,79}\.java$/.test(n)||typeof files[n]!=="string"||files[n].length>12000)||
      typeof stdin!=="string"||stdin.length>4096||!allowed.has(signature(files))) throw new Error("Unapproved fixture");
    const dir=mkdtempSync(join(tmpdir(),"codlumi-local-"));
    const name="codlumi-local-"+randomUUID();
    try{
      for(const n of names) writeFileSync(join(dir,n),files[n]);
      const run=await runDocker(["run","--rm","-i","--name",name,"--network=none","--log-driver=none","--memory=512m","--cpus=1","--pids-limit=64","--read-only","--tmpfs","/tmp:rw,nosuid,nodev,size=64m","--cap-drop=ALL","--security-opt=no-new-privileges","--user","10001:10001","--mount","type=bind,source="+dir+",target=/work,readonly","--entrypoint","/bin/sh","codlumi-java-runner:local","-c",'javac -d /tmp /work/*.java || exit 42; exec java -cp /tmp "$1"',"fixture",entryClass],{input:stdin,timeout:10000,signal});
      const {timedOut,outputLimitExceeded}=run;
      if(!timedOut&&!outputLimitExceeded&&(run.status===null||[125,126,127].includes(run.status))) throw new Error("Docker execution failed");
      return {stdout:(run.stdout??"").slice(0,8192),stderr:(run.stderr??"").slice(0,8192),exitCode:run.status??1,timedOut,compileError:run.status===42,outputLimitExceeded};
    }finally{
      try {
        await runDocker(["rm","-f",name]);
        const check=await runDocker(["ps","-aq","--filter","name=^/"+name+"$"]);
        if(check.timedOut||check.outputLimitExceeded||check.status!==0||check.stdout.trim()) throw new Error("Container cleanup not verified");
      } finally {
        rmSync(dir,{recursive:true,force:true});
      }
    }
  };
}
