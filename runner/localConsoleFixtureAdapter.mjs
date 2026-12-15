import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
      const run=spawnSync("docker",["run","--rm","-i","--name",name,"--network=none","--log-driver=none","--memory=512m","--cpus=1","--pids-limit=64","--read-only","--tmpfs","/tmp:rw,nosuid,nodev,size=64m","--cap-drop=ALL","--security-opt=no-new-privileges","--user","10001:10001","--mount","type=bind,source="+dir+",target=/work,readonly","--entrypoint","/bin/sh","codlumi-java-runner:local","-c",'javac -d /tmp /work/*.java || exit 42; exec java -cp /tmp "$1"',"fixture",entryClass],{input:stdin,encoding:"utf8",timeout:10000,maxBuffer:32768});
      const timedOut=run.error?.code==="ETIMEDOUT";
      const outputLimitExceeded=run.error?.code==="ENOBUFS"||(run.stdout?.length??0)>8192||(run.stderr?.length??0)>8192;
      if(run.error&&!timedOut&&!outputLimitExceeded) throw run.error;
      if(!timedOut&&!outputLimitExceeded&&(run.status===null||[125,126,127].includes(run.status))) throw new Error("Docker execution failed");
      return {stdout:(run.stdout??"").slice(0,8192),stderr:(run.stderr??"").slice(0,8192),exitCode:run.status??1,timedOut,compileError:run.status===42,outputLimitExceeded};
    }finally{
      spawnSync("docker",["rm","-f",name],{timeout:10000,stdio:"ignore"});
      const check=spawnSync("docker",["ps","-aq","--filter","name=^/"+name+"$"],{encoding:"utf8",timeout:10000});
      rmSync(dir,{recursive:true,force:true});
      if(check.error||check.status!==0||check.stdout.trim()) throw new Error("Container cleanup not verified");
    }
  };
}
