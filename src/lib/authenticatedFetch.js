import { supabase } from "./supabase";
export async function authenticatedFetch(path, options = {}) {
  if (!["/api/coach", "/api/evaluate", "/api/interview", "/api/generate-assessment", "/api/complete-assessment", "/api/submit-execution", "/api/execution-status", "/api/generated-assessment"].includes(path)) throw new Error("Invalid API endpoint.");
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) throw new Error("Please sign in again.");
  const headers = new Headers(options.headers);
  headers.set("Authorization", "Bearer " + data.session.access_token);
  const response = await fetch(path, { ...options, headers, redirect: "error" });
  const body = await response.clone().text();
  try { JSON.parse(body); } catch {
    throw new Error(`API returned an empty or invalid response (HTTP ${response.status}). Start the full backend with npx vercel dev and check the server logs.`);
  }
  return response;
}
