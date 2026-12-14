export function createGeneratedGemini({apiKey=process.env.GEMINI_API_KEY,fetchImpl=fetch}={}){
 if(typeof apiKey!=="string"||!apiKey.trim()) throw new Error("Gemini configuration missing");
 return async function generate({prompt,signal}){
  if(typeof prompt!=="string"||!prompt.length||prompt.length>20000) throw new Error("Invalid generation prompt");
  const deadline=AbortSignal.timeout(30000);
  const combined=signal?AbortSignal.any([signal,deadline]):deadline;
  const response=await fetchImpl("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",{
   method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":apiKey},
   body:JSON.stringify({contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{responseMimeType:"application/json",maxOutputTokens:8192}}),signal:combined
  });
  if(!response.ok) throw new Error("Generation provider unavailable");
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
