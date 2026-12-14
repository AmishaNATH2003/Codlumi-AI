import {spawnSync} from "node:child_process";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";

const name="codlumi-probe-"+randomUUID();
try{
 const result=spawnSync("docker",["run","--rm","--name",name,"--network","none","--read-only","--tmpfs","/tmp:rw,nosuid,nodev,size=32m","--memory","512m","--cpus","1","--pids-limit","64","--cap-drop","ALL","--security-opt","no-new-privileges","--user","10001:10001","--entrypoint","/bin/sh","codlumi-java-runner:local","-ec",
 'test "$(id -u)" = 10001; test ! -w /work; test ! -w /; test ! -S /var/run/docker.sock; test -z "${GEMINI_API_KEY:-}"; test -z "${SUPABASE_SERVICE_ROLE_KEY:-}"; grep -Eq "^NoNewPrivs:[[:space:]]+1$" /proc/self/status; grep -Eq "^CapEff:[[:space:]]+0+$" /proc/self/status; touch /tmp/probe; rm /tmp/probe; java -version; echo CODLUMI_LOCAL_RUNTIME_RESTRICTIONS_PASSED'
 ],{encoding:"utf8",timeout:30000,maxBuffer:65536});
 assert.ifError(result.error);
 assert.equal(result.status,0,result.stderr);
 assert.match(result.stdout,/CODLUMI_LOCAL_RUNTIME_RESTRICTIONS_PASSED/);
 console.log("CODLUMI_LOCAL_RUNTIME_RESTRICTIONS_PASSED");
}finally{
 spawnSync("docker",["rm","-f",name],{timeout:10000,stdio:"ignore"});
}
