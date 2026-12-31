import assert from "node:assert/strict";
import {Sandbox} from "e2b";
import {createE2BConsoleAdapter} from "./e2bConsoleAdapter.mjs";
import {gradeGeneratedJava} from "./generatedGrader.mjs";

if(process.env.E2B_LIVE_TEST_ENABLED!=="1" || !process.env.E2B_API_KEY || !process.env.E2B_JAVA_TEMPLATE_ID) throw new Error("Explicit live test configuration required");
const observe=createE2BConsoleAdapter({createSandbox:(id,options)=>Sandbox.create(id,options),templateId:process.env.E2B_JAVA_TEMPLATE_ID,enabled:true,maxSessions:4});
const main="class Main { public static void main(String[] args){System.out.println(Cart.total(new java.util.Scanner(System.in).nextInt()));} }";
const reference={"Main.java":main,"Cart.java":"class Cart { static int total(int n){return n*2;} }"};
const starter={"Main.java":main,"Cart.java":"class Cart { static int total(int n){return 0;} }"};
const manifest={protocol:"console-v1",entryClass:"Main",cases:[
 {id:"empty",stdin:"0\n",expectedStdout:"0\n"},
 {id:"total",stdin:"2\n",expectedStdout:"4\n"}
]};
for(const [label,files,expected] of [["reference",reference,100],["starter",starter,50]]){
 const result=await gradeGeneratedJava({files,manifest,observe,signal:AbortSignal.timeout(90000)});
 assert.equal(result.correctness,expected);
 assert.equal(result.total,2);
 console.log(label+": score="+result.correctness+"; "+JSON.stringify(result.tests));
}
console.log("Cloud generated assessment grading passed");
