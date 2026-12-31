import process from "node:process";
import { executionBackend } from "../server/executionBackend.mjs";
import { protectExecution } from "../server/security.mjs";

export default async function handler(req,res) {
  res.setHeader("Cache-Control","no-store");
  // Deliberately fail closed until private queue connectivity and isolation are verified.
  if (process.env.EXECUTION_ENABLED !== "true") return res.status(503).json({error:"Code execution is not available yet."});
  if (!(await protectExecution(req,res))) return;
  const {assessmentId,files,mode="tests",stdin=""} = req.body;
  if(!["tests","console"].includes(mode) || typeof stdin!=="string" || stdin.length>4096 || (mode==="tests" && stdin!==""))return res.status(400).json({error:"Invalid execution mode or input."});
  const generated=typeof assessmentId==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(assessmentId);
  if(mode==="console" && (!generated || process.env.CONSOLE_EXECUTION_ENABLED!=="true"))return res.status(503).json({error:"Standalone Java execution is not available yet."});
  if(generated && process.env.GENERATED_EXECUTION_ENABLED!=='true') return res.status(503).json({error:'Generated execution is not available yet.'});
  if ((!generated && assessmentId !== 1) || !files || typeof files !== "object" || Array.isArray(files)) return res.status(400).json({error:"Invalid execution submission."});
  const names = Object.keys(files);
  const allowed = ["UserService.java","UserController.java","UserServiceTest.java"];
  if (generated ? (names.length<2 || names.length>3 || names.some(name=>! /^[A-Z][A-Za-z0-9_]{0,79}\.java$/.test(name) || typeof files[name]!=="string" || files[name].length>12000)) : (!names.includes("UserService.java") || !names.includes("UserController.java") || names.some(name=>!allowed.includes(name) || typeof files[name] !== "string" || files[name].length > 12000))) return res.status(400).json({error:"Invalid Java project files."});
  // No browser-supplied owner, score, test manifest or lease is accepted.
  try {
    const backend=await executionBackend();
    return res.status(202).json(await (mode==="console"?backend.submitConsole(req.codlumiUserId,assessmentId,files,stdin):generated?backend.submitGenerated(req.codlumiUserId,assessmentId,files):backend.submit(req.codlumiUserId,files)));
  } catch(error) {
    if(error?.message==="Assessment not found") return res.status(404).json({error:"Assessment not found."});
    if(error?.message==="Invalid submission") return res.status(400).json({error:"Invalid Java project files."});
    if (["Active execution exists","Submission limit reached","Queue capacity reached"].includes(error?.message)) return res.status(429).json({error:"Execution capacity or submission limit reached."});
    return res.status(503).json({error:"Execution temporarily unavailable."});
  }
}
