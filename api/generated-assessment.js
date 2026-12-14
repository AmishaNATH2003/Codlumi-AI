import process from "node:process";
import {protectAi} from "../server/security.mjs";
import {generationBackend} from "../server/generationBackend.mjs";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store");
 if(process.env.GENERATED_ASSESSMENTS_ENABLED!=="true") return res.status(503).json({error:"Verified generation is not available yet."});
 // Existing authenticated quota also bounds polling and retrieval.
 if(!(await protectAi(req,res))) return;
 const {action,difficulty,id}=req.body;
 if(action==="submit"){
  if(!["beginner","intermediate","advanced"].includes(difficulty)) return res.status(400).json({error:"Invalid difficulty."});
 }else if(!["status","read"].includes(action)||typeof id!=="string"||!uuid.test(id)) return res.status(400).json({error:"Invalid generation request."});
 try{
  const backend=await generationBackend();
  const user=req.codlumiUserId;
  if(action==="submit") return res.status(202).json(await backend.submit(user,difficulty));
  const result=await backend[action](user,id);
  return result?res.status(200).json(result):res.status(404).json({error:"Assessment or job not found."});
 }catch(e){
  if(["Active generation exists","Generation limit reached","Global generation limit reached","Generation queue full"].includes(e?.message)) return res.status(429).json({error:"Generation capacity or quota reached."});
  return res.status(503).json({error:"Generation temporarily unavailable."});
 }
}
