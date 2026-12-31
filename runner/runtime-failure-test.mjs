import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {randomUUID} from "node:crypto";

const fixtures=[
 {name:"compile-error",source:"class Main { invalid syntax }",expected:"compile-error"},
 {name:"runtime-error",source:'class Main { public static void main(String[] args) { throw new IllegalStateException(); } }',expected:"runtime-error"},
 {name:"timeout",source:"class Main { public static void main(String[] args) { while(true) {} } }",expected:"timeout"},
 {name:"output-limit",source:'class Main { public static void main(String[] args) { while(true) System.out.println("0123456789"); } }',expected:"output-limit"}
];
for(const fixture of fixtures){
 const name="codlumi-failure-"+randomUUID();
 try{
  const result=spawnSync("docker",["run","--rm","-i","--name",name,"--network","none","--read-only","--tmpfs","/tmp:rw,nosuid,nodev,size=64m","--memory","512m","--cpus","1","--pids-limit","64","--cap-drop","ALL","--security-opt","no-new-privileges","--user","10001:10001","--entrypoint","/bin/sh","codlumi-java-runner:local","-c",
   'cd /tmp && cat > Main.java && { javac Main.java || exit 42; } && java -cp /tmp Main'
  ],{input:fixture.source,encoding:"utf8",timeout:15000,maxBuffer:32768});
  if(fixture.expected==="compile-error"){assert.ifError(result.error);assert.equal(result.status,42);}
  else if(fixture.expected==="runtime-error"){assert.ifError(result.error);assert.equal(result.status,1);assert.match(result.stderr,/IllegalStateException/);}
  else if(fixture.expected==="timeout"){assert.equal(result.error?.code,"ETIMEDOUT");}
  else{assert.equal(result.error?.code,"ENOBUFS");}
 }finally{
  spawnSync("docker",["rm","-f",name],{timeout:10000,stdio:"ignore"});
  const remaining=spawnSync("docker",["ps","-aq","--filter","name=^/"+name+"$"],{encoding:"utf8",timeout:10000});
  assert.ifError(remaining.error);
  assert.equal(remaining.status,0,remaining.stderr);
  assert.equal(remaining.stdout.trim(),"","Fixture container still exists");
 }
 console.log("PASS "+fixture.name);
}
console.log("CODLUMI_RUNTIME_FAILURES_PASSED");
