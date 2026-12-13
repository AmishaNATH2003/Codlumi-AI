import process from "node:process";
import { protectAi } from "../server/security.mjs";

export default async function handler(req,res) {
  res.setHeader("Cache-Control","no-store");
  // Deliberately fail closed until private queue connectivity and isolation are verified.
  if (process.env.EXECUTION_ENABLED !== "true") return res.status(503).json({error:"Code execution is not available yet."});
  if (!(await protectAi(req,res))) return;
  const {assessmentId,files} = req.body;
  if (assessmentId !== 1 || !files || typeof files !== "object" || Array.isArray(files)) return res.status(400).json({error:"Invalid execution submission."});
  const names = Object.keys(files);
  const allowed = ["UserService.java","UserController.java","UserServiceTest.java"];
  if (!names.includes("UserService.java") || !names.includes("UserController.java") || names.some(name=>!allowed.includes(name) || typeof files[name] !== "string" || files[name].length > 12000)) return res.status(400).json({error:"Invalid Java project files."});
  // No browser-supplied owner, score, test manifest or lease is accepted.
  // Queue writer intentionally not connected until restricted credentials are provisioned.
  return res.status(503).json({error:"Private execution queue is not connected."});
}
