// Real local PostgreSQL + Java fixture integration.
// Default: trusted Docker fixtures, no E2B. Explicit live test: two trusted E2B
// fixtures over authenticated loopback HTTPS. LOCAL_CONSOLE_HTTPS_TEST uses
// the same loopback transport with local Docker fixtures (no E2B credits).
// No public gates changed.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { stat } from "node:fs/promises";
import { Pool } from "pg";
import { createExecutionAdmission } from "../server/executionAdmission.mjs";
import { createPostgresQueue } from "./postgresQueue.mjs";
import { createLocalConsoleFixtureAdapter } from "./localConsoleFixtureAdapter.mjs";
import { createE2BConsoleAdapter } from "./e2bConsoleAdapter.mjs";
import { createLocalSandboxBudget } from "./localSandboxBudget.mjs";
import { createConsoleFixtureHttpsTransport } from "./consoleFixtureHttpsTransport.mjs";
import { createFixtureTracer } from "./consoleFixtureDiagnostics.mjs";
import { createRuntimeService } from "./runtimeService.mjs";
import { createRuntimeTransport } from "./runtimeTransport.mjs";
import { createIsolatedObserver } from "./isolatedObserver.mjs";
import { runOneJob } from "./worker.mjs";

const localMode = process.env.LOCAL_CONSOLE_INTEGRATION_TEST === "1";
const liveMode = process.env.E2B_CONSOLE_INTEGRATION_TEST === "1";
const localHttpsMode = process.env.LOCAL_CONSOLE_HTTPS_TEST === "1";
const useHttps = liveMode || localHttpsMode;
const deadlineProfile = liveMode ? "e2b-development" : "standard";
const liveFixture = process.env.E2B_CONSOLE_FIXTURE_CASE;
assert.ok(liveFixture === undefined || (liveMode && ["valid", "invalid"].includes(liveFixture)), "E2B_CONSOLE_FIXTURE_CASE must be valid or invalid and is live-mode only");
assert.equal([localMode, liveMode, localHttpsMode].filter(Boolean).length, 1, "Choose exactly one explicit disposable database test mode");
const { report, run: trace } = createFixtureTracer();
report("mode", { mode: liveMode ? "e2b-https" : localHttpsMode ? "local-https" : "local-in-process" });
if (useHttps) assert.ok(process.env.LOCAL_RUNTIME_TLS_KEY && process.env.LOCAL_RUNTIME_TLS_CERT, "Local TLS files required");
if (liveMode) {
  assert.ok(process.env.E2B_API_KEY, "E2B API credential required");
  assert.ok(process.env.E2B_JAVA_TEMPLATE_ID, "Java sandbox template required");
  assert.ok(process.env.E2B_BUDGET_DIRECTORY, "Existing local sandbox budget directory required");
}

const reference = {
  "Main.java": "class Main { public static void main(String[] args){System.out.println(Cart.total(new java.util.Scanner(System.in).nextInt()));} }",
  "Cart.java": "class Cart { static int total(int n){return n*2;} }",
};
const invalid = {...reference, "Cart.java": "class Cart { invalid syntax }"};
const fixtures = [["valid", reference, "exited"], ["invalid", invalid, "compile_error"]]
  .filter(([label]) => liveFixture === undefined || label === liveFixture);
if (liveFixture) report("single-live-fixture", { fixture: liveFixture });
const manifest = {protocol:"console-v1", entryClass:"Main", cases:[
  {id:"first", stdin:"HIDDEN_INPUT_ONE", expectedStdout:"HIDDEN_ANSWER_ONE"},
  {id:"second", stdin:"HIDDEN_INPUT_TWO", expectedStdout:"HIDDEN_ANSWER_TWO"},
]};
const stdin = "21\n";
const token = randomBytes(32).toString("hex");

let execute;
if (liveMode) {
  // The per-process cap is exactly the selected fixture count (one or two). Reserve
  // from the existing persistent ledger before each provider call.
  const directory = process.env.E2B_BUDGET_DIRECTORY;
  assert.ok((await stat(directory)).isDirectory(), "Use the existing budget directory");
  const maxSessions = Number(process.env.E2B_TOTAL_SESSIONS ?? 0);
  const dailySessions = Number(process.env.E2B_DAILY_SESSIONS ?? 0);
  assert.ok(maxSessions > 0 && dailySessions > 0, "Explicit nonzero ledger limits required");
  const reserveSlot = createLocalSandboxBudget({directory, maxSessions, dailySessions});
  const reserve = () => trace("budget-reservation", reserveSlot);
  const { Sandbox } = await import("e2b");
  execute = createE2BConsoleAdapter({
    createSandbox: async (id, options) => {
      const sandbox = await trace("sandbox-create", () => Sandbox.create(id, options));
      // Instrument only fixed operation categories; never log a command or source.
      return {
        files: { write: (...args) => trace("sandbox-file-write", () => sandbox.files.write(...args)) },
        commands: { run: (command, options) => {
          const stage = command.includes("/bin/javac ") ? "sandbox-compile" :
            command.includes("/bin/java ") ? "sandbox-run" : "sandbox-bounded-read";
          return trace(stage, () => sandbox.commands.run(command, options));
        }},
        kill: () => trace("sandbox-cleanup", () => sandbox.kill()),
      };
    },
    templateId: process.env.E2B_JAVA_TEMPLATE_ID,
    enabled: true, maxSessions: fixtures.length, reserve,
  });
} else {
  execute = createLocalConsoleFixtureAdapter({trustedProjects:[reference, invalid]});
}
let calls = 0;
const active = new Set();
const runtimeHandle = createRuntimeService({token, enabled:true, deadlineProfile, execute: async input => {
  // Admit only the exact two hardcoded developer fixtures, never candidate code.
  assert.equal(input.entryClass, "Main");
  assert.equal(input.stdin, stdin);
  assert.equal(input.includeDiagnostics, true);
  const matching = fixtures.some(([, project]) =>
    Object.keys(input.files).length === Object.keys(project).length &&
    Object.entries(project).every(([name, source]) => input.files[name] === source));
  assert.ok(matching, "Unapproved fixture");
  assert.ok(calls < fixtures.length, "Selected fixture execution limit");
  calls++;
  report("fixture-admitted", { ordinal: calls });
  const pending = trace("fixture-execute", () => execute(input));
  active.add(pending);
  try { return await pending; }
  finally { active.delete(pending); }
}});
const handle = async request => {
  // Validate the serialization only after the test credential matches; the
  // normal service still owns authentication and request validation.
  if (request.authorization === "Bearer " + token) {
    const payload = JSON.parse(request.body);
    assert.deepEqual(Object.keys(payload).sort(), ["entryClass","files","includeDiagnostics","protocol","stdin"]);
    assert.equal(payload.stdin, stdin);
    assert.equal(payload.includeDiagnostics, true);
    assert.doesNotMatch(request.body, /HIDDEN_INPUT|HIDDEN_ANSWER/);
    report("trusted-request-validated");
  }
  const response = await runtimeHandle(request);
  report("runtime-service-response", { status: response.status });
  return response;
};
// Exercise the real transport's authenticated request/response serialization
// in process. This is not a live TLS or public sandbox security test.
const transport = createRuntimeTransport({
  endpoint:"https://fixture.example.test/execute", token, deadlineProfile,
  fetchImpl:async (_url, options)=>{
    const response = await handle({method:options.method, authorization:options.headers.Authorization, body:options.body, signal:options.signal});
    return Response.json(response.body,{status:response.status});
  },
});
let liveTransport;
let observe = createIsolatedObserver({transport, deadlineProfile});
const pool = new Pool({host:"127.0.0.1",port:15432,user:"postgres",password:"local-test-only",database:"postgres",max:1,connectionTimeoutMillis:5000,statement_timeout:10000});
let db;
try {
  db = await pool.connect();
  await db.query("begin");
  await db.query("lock table codlumi_private.execution_jobs in exclusive mode");
  const {rows:[pending]}=await db.query("select count(*)::int as count from codlumi_private.execution_jobs where status in ('queued','running')");
  assert.equal(pending.count,0,"Use an idle disposable database");
  const owner=randomUUID(), other=randomUUID(), artifact=randomUUID();
  await db.query("insert into auth.users(id) values($1),($2)",[owner,other]);
  await db.query("insert into codlumi_private.generated_artifacts(id,user_id,version,artifact,manifest,verification) values($1,$2,1,$3,$4,'{}')",[artifact,owner,JSON.stringify({runtime:"java21",starterFiles:reference}),JSON.stringify(manifest)]);

  // These changes are confined to the test transaction and always rolled back.
  await db.query("alter table codlumi_private.execution_jobs drop constraint execution_generated_release_gate");
  await db.query("alter table codlumi_private.execution_jobs drop constraint execution_console_release_gate");
  await db.query("grant execute on function codlumi_private.admit_generated_console(uuid,uuid,jsonb,text) to codlumi_execution_submitter");
  await db.query("grant execute on function codlumi_private.read_generated_grading_manifest(uuid,uuid) to codlumi_execution_worker");
  if (useHttps) {
    liveTransport = await createConsoleFixtureHttpsTransport({
      token, handle, keyPath: process.env.LOCAL_RUNTIME_TLS_KEY,
      certPath: process.env.LOCAL_RUNTIME_TLS_CERT, report, deadlineProfile,
    });
    observe = createIsolatedObserver({transport:liveTransport.transport, deadlineProfile});
  }
  const admission=createExecutionAdmission(db);
  for (const [label, files, expected] of fixtures) {
    await db.query("set local role codlumi_execution_submitter");
    const job=await admission.submitConsole(owner,artifact,files,stdin);
    assert.equal(job.status,"queued");
    assert.equal(await admission.status(other,job.id),null);
    await db.query("reset role");
    await db.query("set local role codlumi_execution_worker");
    const worker=await runOneJob({
      queue:createPostgresQueue(db), enabled:true, generatedEnabled:true, consoleEnabled:true, deadlineProfile,
      generatedObserve:(input)=>trace("worker-observe", () => observe(input)), executor:async()=>assert.fail("Predefined grading is not a console run"),
    });
    assert.equal(worker.status,"recorded");
    await db.query("reset role");
    const {rows:[row]}=await db.query("select files,stdin,status,result from codlumi_private.execution_jobs where id=$1",[job.id]);
    assert.equal(row.status,"completed");
    assert.deepEqual(row.files,{});
    assert.equal(row.stdin,"");
    if (row.result?.kind !== "console") {
      report("queue-recorded-unavailable", { fixture: label, observationsStarted: calls });
      assert.fail("Console result unavailable; inspect the preceding fixed-stage diagnostics. Do not retry E2B blindly.");
    }
    assert.equal(row.result.outcome,expected);
    assert.equal(row.result.testsExecuted,false);
    assert.equal(Object.hasOwn(row.result,"correctness"),false);
    assert.doesNotMatch(JSON.stringify(row.result), /HIDDEN_INPUT|HIDDEN_ANSWER/);
    if(label==="valid"){
      assert.equal(row.result.stdout.trim(),"42");
      assert.equal(row.result.exitCode,0);
    } else {
      assert.match(row.result.stderr,/error:/);
      assert.notEqual(row.result.exitCode,0);
    }
    await db.query("set local role codlumi_execution_submitter");
    assert.deepEqual((await admission.status(owner,job.id)).result,row.result);
    assert.equal(await admission.status(other,job.id),null);
    await db.query("reset role");
    console.log("PASS "+label+" console output through database, lease, worker and runtime");
  }
  assert.equal(calls, fixtures.length, "Exactly one isolated execution per console job");
  await db.query("rollback");
  console.log(liveMode && liveFixture ? "CODLUMI_E2B_CONSOLE_SINGLE_FIXTURE_PASSED" : liveMode ? "CODLUMI_E2B_CONSOLE_HTTPS_INTEGRATION_PASSED" : localHttpsMode ? "CODLUMI_LOCAL_CONSOLE_HTTPS_INTEGRATION_PASSED" : "CODLUMI_LOCAL_CONSOLE_INTEGRATION_PASSED");
} finally {
  try { if(db){try{await db.query("rollback");}finally{db.release();}} }
  finally {
    try {
      if (liveTransport) await liveTransport.close();
      await Promise.allSettled([...active]);
    } finally { await pool.end(); }
  }
}
