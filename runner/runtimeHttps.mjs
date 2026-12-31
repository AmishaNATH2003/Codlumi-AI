import {createServer} from "node:https";
import {runtimeDeadlines} from "./runtimeDeadlines.mjs";

export function createRuntimeHttps({key,cert,handle,deadlineProfile="standard"}={}){
 const limits=runtimeDeadlines(deadlineProfile);
 if(!key||!cert||typeof handle!=="function")throw new Error("TLS and runtime handler required");
 const server=createServer({key,cert,minVersion:"TLSv1.2",maxHeaderSize:8192},async(req,res)=>{
  const controller=new AbortController();
  res.once("close",()=>controller.abort());
  const send=(status,body)=>{
   if(res.destroyed||res.writableEnded)return;
   res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store","Connection":"close"});
   res.end(JSON.stringify(body));
  };
  try{
   if(req.url!=="/execute"){send(404,{error:"Not found"});return;}
   if(req.method!=="POST"){send(405,{error:"Method not allowed"});return;}
   if(req.headers["content-type"]?.split(";")[0].trim()!=="application/json"){send(415,{error:"Unsupported media type"});return;}
   const chunks=[];
   let size=0;
   for await(const chunk of req){
    size+=chunk.length;
    if(size>100000){send(413,{error:"Request too large"});return;}
    chunks.push(chunk);
   }
   let body;
   try{body=new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks));}
   catch{send(400,{error:"Invalid request"});return;}
   const result=await handle({method:req.method,authorization:req.headers.authorization,body,signal:controller.signal});
   send(result.status,result.body);
  }catch{send(503,{error:"Runtime unavailable"});}
 });
 server.requestTimeout=5000;
 server.headersTimeout=5000;
 server.keepAliveTimeout=1000;
 server.maxConnections=8;
 server.setTimeout(limits.socketMs,socket=>socket.destroy());
 return server;
}

export async function listenLocalRuntime(server,{port=8443}={}){
 if(!Number.isInteger(port)||port<0||port>65535)throw new Error("Invalid port");
 await new Promise((resolve,reject)=>{
  server.once("error",reject);
  server.listen(port,"127.0.0.1",()=>{server.removeListener("error",reject);resolve();});
 });
 return server.address();
}
