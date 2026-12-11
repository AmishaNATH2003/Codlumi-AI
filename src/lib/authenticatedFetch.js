import { supabase } from "./supabase";
export async function authenticatedFetch(path, options = {}) {
  if (!["/api/coach", "/api/evaluate", "/api/interview", "/api/generate-assessment"].includes(path)) throw new Error("Invalid AI endpoint.");
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) throw new Error("Please sign in again.");
  const headers = new Headers(options.headers);
  headers.set("Authorization", "Bearer " + data.session.access_token);
  return fetch(path, { ...options, headers, redirect: "error" });
}
