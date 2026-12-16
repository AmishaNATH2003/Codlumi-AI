import {buildGeneratedJavaPrompt,validateGeneratedJavaResponse} from "./generatedJavaPrompt.mjs";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Internal background-worker boundary. Dependencies must be trusted.
export function createGeneratedJavaWorkflow({generate,publish}){
 if(typeof generate!=="function"||typeof publish!=="function") throw new Error("Trusted generation dependencies required");
 return async function run({userId,difficulty,signal}){
  if(typeof userId!=="string"||!uuid.test(userId)) throw new Error("Invalid owner");
  const prompt=buildGeneratedJavaPrompt(difficulty);
  signal?.throwIfAborted();
  const raw=await generate({prompt,signal});
  signal?.throwIfAborted();
  if(typeof raw!=="string"||raw.length>200000) throw new Error("Invalid generation response");
  const {metadata,artifact,manifest}=validateGeneratedJavaResponse(JSON.parse(raw),difficulty);
  const published=await publish({userId,metadata,artifact,manifest});
  if(typeof published?.id!=="string"||!uuid.test(published.id)) throw new Error("Invalid publication");
  return {...metadata,id:published.id,runtime:artifact.runtime,files:{...artifact.starterFiles},startingFile:manifest.entryClass+".java",tests:artifact.tests.map(({id,description})=>({id,description}))};
 };
}
