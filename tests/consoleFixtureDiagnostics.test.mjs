import test from "node:test";
import assert from "node:assert/strict";
import { fixtureFailure, createFixtureTracer } from "../runner/consoleFixtureDiagnostics.mjs";

test("fixture diagnostics retain only allowlisted error metadata", () => {
  const error = Object.assign(new Error("PRIVATE_API_KEY and candidate source"), {
    name: "PRIVATE_PROVIDER_IDENTIFIER", code: "PRIVATE_TOKEN",
    statusCode: 429, result: { exitCode: 1, stdout: "PRIVATE_OUTPUT" },
  });
  assert.deepEqual(fixtureFailure(error), {name:"Error",status:429,exitCode:1});
  assert.equal(fixtureFailure({name:"AbortError",code:"ABORT_ERR"}).code,"ABORT_ERR");
  assert.deepEqual(fixtureFailure({status:200,code:"untrusted",name:"secret"}),{name:"Error"});
});

test("fixture diagnostics report elapsed time without exposing results or exception messages", async () => {
  const messages = [];
  let clock = 0;
  const {run} = createFixtureTracer({write:line=>messages.push(line),now:()=>clock++});
  assert.equal(await run("fixture-success", async()=> "PRIVATE_SOURCE"),"PRIVATE_SOURCE");
  const error = Object.assign(new Error("PRIVATE_SECRET"),{code:"ECONNRESET"});
  await assert.rejects(run("fixture-failure",async()=>{throw error;}),value=>value===error);
  assert.equal(messages.length,4);
  assert.match(messages[1],/fixture-success:ok.*"elapsedMs":1/);
  assert.match(messages[3],/fixture-failure:failed.*"code":"ECONNRESET"/);
  assert.doesNotMatch(messages.join("\n"),/PRIVATE/);
});
