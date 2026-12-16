import process from "node:process";
import { Buffer } from "node:buffer";
import { createClient } from "@supabase/supabase-js";

const MAX_BYTES = 256 * 1024;
const unavailable = (res) => { res.status(503).json({ error: "AI service temporarily unavailable." }); return false; };

// Dependency injection is for unit tests only; production uses verified Supabase users.
async function protectRequest(req, res, deps, consumeQuota) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Only POST requests are allowed." }); return false;
  }
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers?.["content-type"] || "")) {
    res.status(415).json({ error: "JSON content required." }); return false;
  }
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    res.status(400).json({ error: "Invalid JSON request." }); return false;
  }
  if (Buffer.byteLength(JSON.stringify(req.body)) > MAX_BYTES) {
    res.status(413).json({ error: "Request is too large." }); return false;
  }
  const match = /^Bearer ([^\s]{1,8192})$/i.exec(req.headers?.authorization || "");
  if (!match) { res.status(401).json({ error: "Please sign in." }); return false; }
  let stage = "configuration";
  try {
    const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    if (!deps.verify && (!url || !key)) {
      console.error("[Codlumi security] Missing auth configuration", { url: Boolean(url), publishableKey: Boolean(key) });
      return unavailable(res);
    }
    stage = "verify-user";
    const verify = deps.verify || (async (token) => {
      const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data, error } = await client.auth.getUser(token);
      if (error && ![400,401,403,422].includes(error.status)) throw error;
      return error ? null : data.user;
    });
    const user = await verify(match[1]);
    if (!user?.id || user.is_anonymous) { res.status(401).json({ error: "Invalid or expired session." }); return false; }
    if (!user.email_confirmed_at) { res.status(403).json({ error: "Verify your email before using AI." }); return false; }
    if (!consumeQuota) { req.codlumiUserId = user.id; return true; }
    stage = "consume-quota";
    const consume = deps.consume || (async (id) => {
      const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (!secret) { stage = "missing-service-role-key"; throw new Error("Quota configuration missing"); }
      const client = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data, error } = await client.rpc("codlumi_consume_ai_quota", { p_user_id: id });
      if (error) throw error;
      return data;
    });
    const allowed = await consume(user.id);
    if (allowed === false) {
      res.setHeader("Retry-After", "60");
      res.status(429).json({ error: "AI usage limit reached. Try again later." }); return false;
    }
    if (allowed !== true) { console.error("[Codlumi security] Unexpected quota result", { type: typeof allowed }); return unavailable(res); }
    req.codlumiUserId = user.id;
    return true;
  } catch (error) {
    console.error("[Codlumi security]", { stage, code: error?.code, status: error?.status, name: error?.name });
    return unavailable(res);
  }
}

export function protectAi(req,res,deps={}) { return protectRequest(req,res,deps,true); }
export function protectExecution(req,res,deps={}) { return protectRequest(req,res,deps,false); }
