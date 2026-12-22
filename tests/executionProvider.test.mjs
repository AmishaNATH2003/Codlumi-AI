import { test } from "node:test";
import assert from "node:assert/strict";
import { executeJava } from "../server/executionProvider.mjs";

const input = { assessmentId: 1, files: {"UserService.java":"class UserService {}"}, expectedIds:["validation","missing-user"] };
const config = {endpoint:"https://runner.example.invalid/execute",secret:"test-only"};
const run = (fetcher, overrides={}) => executeJava(input,{...config,fetcher,...overrides});

test("sends authenticated request and calculates score from provider outcomes",async()=>{
  const result=await run(async(url,options)=>{
    assert.equal(url.protocol,"https:");
    assert.equal(options.headers.Authorization,"Bearer test-only");
    assert.equal(options.redirect,"error");
    assert.deepEqual(JSON.parse(options.body),{assessmentId:1,language:"java",files:input.files});
    return Response.json({tests:[{id:"validation",status:"passed"},{id:"missing-user",status:"failed"}]});
  });
  assert.equal(result.correctness,50);
});
test("rejects missing configuration and insecure URLs before network calls",async()=>{
  const never=()=>assert.fail("Unexpected network call");
  await assert.rejects(run(never,{secret:""}),/not configured/);
  await assert.rejects(run(never,{endpoint:"http://runner.example.invalid"}),/Invalid execution provider URL/);
});
test("rejects provider errors and malformed test outcomes",async()=>{
  await assert.rejects(run(async()=>new Response("",{status:503})),/unavailable/);
  await assert.rejects(run(async()=>Response.json({tests:[{id:"validation",status:"passed"}]})),/Incomplete/);
});
test("rejects oversized responses",async()=>{
  await assert.rejects(run(async()=>new Response("x".repeat(65537))),/too large/);
});
test("rejects invalid Java filenames before execution",async()=>{
  await assert.rejects(executeJava({...input,files:{"../Bad.java":"class Bad {}"}},{...config,fetcher:()=>assert.fail("Unexpected network call")}),/Invalid Java files/);
});
