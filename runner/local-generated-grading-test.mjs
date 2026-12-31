import assert from "node:assert/strict";
import {createLocalConsoleFixtureAdapter} from "./localConsoleFixtureAdapter.mjs";
import {gradeGeneratedJava} from "./generatedGrader.mjs";

const main="class Main { public static void main(String[] args){System.out.println(Cart.total(new java.util.Scanner(System.in).nextInt()));} }";
const reference={"Main.java":main,"Cart.java":"class Cart { static int total(int n){return n*2;} }"};
const starter={"Main.java":main,"Cart.java":"class Cart { static int total(int n){return 0;} }"};
const invalid={"Main.java":main,"Cart.java":"class Cart { invalid syntax }"};
const manifest={protocol:"console-v1",entryClass:"Main",cases:[
 {id:"empty",stdin:"0\n",expectedStdout:"0\n"},
 {id:"total",stdin:"2\n",expectedStdout:"4\n"}
]};
const observe=createLocalConsoleFixtureAdapter({trustedProjects:[reference,starter,invalid]});
for(const [label,files,expected] of [["reference",reference,100],["starter",starter,50],["invalid",invalid,0]]){
 const result=await gradeGeneratedJava({files,manifest,observe,signal:AbortSignal.timeout(90000)});
 assert.equal(result.correctness,expected);
 assert.equal(result.total,2);
 if(label==="invalid") assert.ok(result.tests.every(t=>t.status==="compile_error"));
 console.log(label+": score="+result.correctness+"; "+JSON.stringify(result.tests));
}
console.log("CODLUMI_LOCAL_GENERATED_GRADING_PASSED");
