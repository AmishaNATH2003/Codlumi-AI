import {setTimeout as sleep} from "node:timers/promises";

export function createGeneratedGemini({apiKey=process.env.GEMINI_API_KEY,fetchImpl=fetch,wait=sleep}={}){
 if(typeof apiKey!=="string"||!apiKey.trim()) throw new Error("Gemini configuration missing");
 return async function generate({prompt,signal}){
  if(typeof prompt!=="string"||!prompt.length||prompt.length>20000) throw new Error("Invalid generation prompt");
  const deadline=AbortSignal.timeout(30000);
  const combined=signal?AbortSignal.any([signal,deadline]):deadline;
  let response;
  for(let attempt=0;attempt<3;attempt++){
   combined.throwIfAborted();
   response=await fetchImpl("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",{
   method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":apiKey},
   body:JSON.stringify({contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{responseMimeType:"application/json",maxOutputTokens:8192}}),signal:combined
  });
   if(response.ok)break;
   await response.body?.cancel().catch(()=>{});
   if(![502,503,504].includes(response.status)||attempt===2)throw new Error("Generation provider unavailable (HTTP "+response.status+")");
   await wait(1000*2**attempt,undefined,{signal:combined});
  }
  if(!response.body)throw new Error("Missing generation response");
  const reader=response.body.getReader();
  const decoder=new TextDecoder();
  let raw="",bytes=0;
  try{
   while(true){
    const {done,value}=await reader.read();
    if(done) break;
    bytes+=value.byteLength;
    if(bytes>1000000) throw new Error("Generation response too large");
    raw+=decoder.decode(value,{stream:true});
   }
   raw+=decoder.decode();
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  combined.throwIfAborted();
  const candidate=JSON.parse(raw).candidates?.[0];
  if(candidate?.finishReason!=="STOP") throw new Error("Incomplete generation");
  const output=candidate.content?.parts?.filter(p=>!p.thought).map(p=>p.text||"").join("");
  if(!output||output.length>200000) throw new Error("Invalid generation output");
  return output;
 };
}
