import process from "node:process";
import { createClient } from "@supabase/supabase-js";
import { protectAi } from "../server/security.mjs";
import { verifyCompletionProof } from "../server/completionProof.mjs";

export default async function handler(req, res) {
  if (!(await protectAi(req, res))) return;
  try {
    const proof = verifyCompletionProof(req.body.completionProof, req.codlumiUserId, "assessment");
    const result = proof?.result;
    if (!proof || !["1","2","3"].includes(result?.assessmentId) || !Number.isInteger(result.overallScore) || result.overallScore < 0 || result.overallScore > 100 || result.evaluationType !== "ai-static-review" || result.testsExecuted !== false) {
      return res.status(400).json({ error: "Invalid or expired assessment proof." });
    }
    const client = createClient(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await client.from("codlumi_verified_activity").insert({
      proof_id: proof.id, user_id: req.codlumiUserId, kind: "assessment",
      subject_id: result.assessmentId, score: result.overallScore,
    });
    if (error && error.code !== "23505") throw error;
    return res.status(200).json({ recorded: true, duplicate: error?.code === "23505" });
  } catch (error) {
    console.error("[Codlumi completion]", { code: error?.code, name: error?.name });
    return res.status(503).json({ error: "Verified completion storage is unavailable." });
  }
}
