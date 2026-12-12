const process = require("node:process");

async function apiFetch(path, options) {
  const base = new URL(process.env.TEST_BASE_URL || "http://localhost:3000");
  if (!["localhost", "127.0.0.1", "[::1]"].includes(base.hostname) || !["http:", "https:"].includes(base.protocol) || base.username || base.password) {
    throw new Error("TEST_BASE_URL must be a local HTTP(S) server.");
  }
  const token = process.env.TEST_ACCESS_TOKEN?.trim();
  if (!token) throw new Error("Set TEST_ACCESS_TOKEN to a verified test user's access token.");
  const headers = new Headers(options.headers);
  headers.set("Authorization", "Bearer " + token);
  return fetch(new URL(path, base), { ...options, headers, redirect: "error", signal: AbortSignal.timeout(90000) });
}
module.exports = { apiFetch };
