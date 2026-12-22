import process from "node:process";
import { Buffer } from "node:buffer";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { challenges } from "../src/data/challenges.js";

const base = new URL(process.env.TEST_BASE_URL || "http://localhost:3000");
assert(["localhost","127.0.0.1"].includes(base.hostname) && base.protocol === "http:", "Local HTTP server required");
assert(process.env.TEST_ACCESS_TOKEN, "Set TEST_ACCESS_TOKEN for a dedicated verified test account");
assert.equal(process.env.TEST_ALLOW_ACTIVITY_WRITE, "yes", "Explicit test activity write consent required");
const token = process.env.TEST_ACCESS_TOKEN.trim().replace(/^Bearer\\s+/i, "");
const client = createClient(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: "Bearer " + token } } });
const {data: identity, error: authError} = await client.auth.getUser(token);
if (authError) {
  console.error("Supabase authentication failed:", { status: authError.status, code: authError.code, name: authError.name });
  process.exit(1);
}
assert(identity?.user?.id, "Supabase returned no authenticated user");
assert(!identity.user.is_anonymous, "Anonymous accounts cannot run this test");
assert(identity.user.email_confirmed_at, "Account email is not verified");
async function post(path, body) {
  const response = await fetch(new URL(path, base), {method:"POST", headers:{"Content-Type":"application/json", Authorization:"Bearer "+token}, body:JSON.stringify(body), signal:AbortSignal.timeout(90000)});
  assert.equal(response.status,200,path+" returned HTTP "+response.status);
  return response.json();
}
const challenge = challenges[1];
const files = {...challenge.files, "UserService.java": `import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
@Service
public class UserService {
    private final UserRepository repository;
    public UserService(UserRepository repository) { this.repository = repository; }
    public User findById(int id) {
        if (id <= 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid ID");
        return repository.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
    }
}`};
assert(challenge.checks.every(check=>check.check(files)), "Fixture must satisfy source checks");
const evaluated = await post("/api/evaluate", {assessmentId:1,title:"Debug a Java REST API",description:challenge.description,instructions:challenge.instructions,files});
assert.equal(typeof evaluated.completionProof,"string","Missing signed proof");
const payload = {completionProof:evaluated.completionProof};
const first = await post("/api/complete-assessment",payload);
assert.equal(first.recorded,true);
assert.equal(first.duplicate,false);
const second = await post("/api/complete-assessment",payload);
assert.equal(second.recorded,true);
assert.equal(second.duplicate,true);
const proofId = JSON.parse(Buffer.from(evaluated.completionProof.split(".")[0],"base64url").toString()).id;
const {data,error} = await client.from("codlumi_verified_activity").select("proof_id,score,kind").eq("proof_id",proofId).single();
assert(!error && data?.kind==="assessment","Protected activity record not readable");
assert.equal(data.score,evaluated.overallScore);
console.log("PASS: evaluation, signed completion, replay protection and protected activity read.");
