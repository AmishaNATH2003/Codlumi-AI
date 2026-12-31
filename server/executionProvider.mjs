import { validateExecutionResult } from "./executionResult.mjs";

export async function executeJava({ assessmentId, files, expectedIds }, { endpoint = process.env.EXECUTION_PROVIDER_URL, secret = process.env.EXECUTION_PROVIDER_TOKEN, fetcher = fetch } = {}) {
  if (!endpoint || !secret) throw new Error("Execution provider not configured");
  const url = new URL(endpoint);
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("Invalid execution provider URL");
  if (!Number.isInteger(assessmentId) || assessmentId !== 1) throw new Error("Unsupported assessment");
  if (!files || typeof files !== "object" || Array.isArray(files)) throw new Error("Invalid files");
  const entries = Object.entries(files);
  if (!entries.length || entries.length > 8 || entries.some(([name,code]) => !/^[A-Za-z][A-Za-z0-9_]*\.java$/.test(name) || typeof code !== "string" || code.length > 12000)) throw new Error("Invalid Java files");
  const response = await fetcher(url, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(20000),
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + secret },
    body: JSON.stringify({ assessmentId, language: "java", files })
  });
  if (!response.ok) throw new Error("Execution provider unavailable");
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 65536) { await reader.cancel(); throw new Error("Execution response too large"); }
      chunks.push(Buffer.from(value));
    }
  } finally { reader.releaseLock(); }
  const result = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  return validateExecutionResult(result, expectedIds);
}
