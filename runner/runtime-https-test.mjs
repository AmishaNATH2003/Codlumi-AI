import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {request} from "node:https";
import {createRuntimeHttps,listenLocalRuntime} from "./runtimeHttps.mjs";
import {createRuntimeService} from "./runtimeService.mjs";
import {createRuntimeTransport} from "./runtimeTransport.mjs";

const [keyPath,certPath]=process.argv.slice(2);
if(!keyPath||!certPath)throw new Error("Usage: node runner/runtime-https-test.mjs <test-key.pem> <test-cert.pem>");
const [key,cert]=await Promise.all([readFile(keyPath),readFile(certPath)]);
const token="local-test-token-".padEnd(40,"x");
const expected={stdout:"fixture",exitCode:0,timedOut:false,compileError:false,outputLimitExceeded:false};
let calls=0;
const handle=createRuntimeService({token,enabled:true,execute:async input=>{
 calls++;
 assert.equal(input.entryClass,"Main");
 assert.equal(input.stdin,"hello");
 return expected;
}});
const server=createRuntimeHttps({key,cert,handle});
try{
 const address=await listenLocalRuntime(server,{port:0});
 const endpoint="https://127.0.0.1:"+address.port+"/execute";
 // Explicitly trust only the supplied test certificate; never disable TLS verification.
 const fetchImpl=(url,options)=>new Promise((resolve,reject)=>{
  const req=request(url,{method:options.method,headers:options.headers,ca:cert,signal:options.signal},res=>{
   const stream=new ReadableStream({
    start(controller){
     res.on("data",chunk=>controller.enqueue(new Uint8Array(chunk)));
     res.on("end",()=>controller.close());
     res.on("error",error=>controller.error(error));
    },
    cancel(){res.destroy();}
   });
   resolve(new Response(stream,{status:res.statusCode,headers:res.headers}));
  });
  req.on("error",reject);
  req.end(options.body);
 });
 const transport=createRuntimeTransport({endpoint,token,fetchImpl});
 const input={files:{"Main.java":"class Main {}","Helper.java":"class Helper {}"},entryClass:"Main",stdin:"hello"};
 assert.deepEqual(await transport(input),expected);
 const unauthorized=createRuntimeTransport({endpoint,token:"z".repeat(40),fetchImpl});
 await assert.rejects(()=>unauthorized(input));
 assert.equal(calls,1);
 console.log("CODLUMI_RUNTIME_HTTPS_INTEGRATION_PASSED");
}finally{
 server.closeAllConnections();
 await new Promise(resolve=>server.close(resolve));
}
