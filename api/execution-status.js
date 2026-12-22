import process from "node:process";
import { protectExecution } from "../server/security.mjs";
import { executionBackend } from "../server/executionBackend.mjs";
export default async function handler(req,res) {
  res.setHeader("Cache-Control","no-store");
  if(process.env.EXECUTION_ENABLED!=="true") return res.status(503).json({error:"Code execution is not available yet."});
  if(!(await protectExecution(req,res))) return;
  const {jobId}=req.body;
  if(typeof jobId!=="string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(jobId)) return res.status(400).json({error:"Invalid job ID."});
  try {
    const backend=await executionBackend();
    if (!(await backend.consumePoll(req.codlumiUserId))) {
      res.setHeader("Retry-After","60");
      return res.status(429).json({error:"Execution status limit reached."});
    }
    const job=await backend.status(req.codlumiUserId,jobId);
    return job?res.status(200).json(job):res.status(404).json({error:"Execution not found."});
  } catch {
    return res.status(503).json({error:"Execution temporarily unavailable."});
  }
}
