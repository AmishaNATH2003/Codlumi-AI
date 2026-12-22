import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import { Buffer } from "node:buffer";
import process from "node:process";

function signature(payload, secret) {
  if (typeof secret !== "string" || Buffer.byteLength(secret) < 32) throw new Error("Completion signing key is not configured");
  return createHmac("sha256", secret).update("codlumi-completion-v1.").update(payload).digest();
}

export function issueCompletionProof(userId, kind, result, secret = process.env.COMPLETION_SIGNING_KEY, now = Date.now()) {
  if (!userId || !["assessment", "interview"].includes(kind)) throw new Error("Invalid completion identity");
  const payload = Buffer.from(JSON.stringify({ version: 1, id: randomUUID(), userId, kind, result, issuedAt: now, expiresAt: now + 3600000 })).toString("base64url");
  return payload + "." + signature(payload, secret).toString("base64url");
}

export function verifyCompletionProof(token, userId, kind, secret = process.env.COMPLETION_SIGNING_KEY, now = Date.now()) {
  if (typeof token !== "string" || token.length > 262144) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts.every(part => /^[A-Za-z0-9_-]+$/.test(part))) return null;
  const [payload, mac] = parts;
  const expected = signature(payload, secret);
  const supplied = Buffer.from(mac, "base64url");
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;
  try {
    const proof = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (proof.version !== 1 || proof.userId !== userId || proof.kind !== kind || !Number.isSafeInteger(proof.issuedAt) || proof.issuedAt > now || proof.expiresAt !== proof.issuedAt + 3600000 || proof.expiresAt <= now) return null;
    return proof;
  } catch { return null; }
}
