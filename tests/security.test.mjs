import test from "node:test";
import assert from "node:assert/strict";
import { protectAi } from "../server/security.mjs";
function response() { return { code: 200, headers: {}, setHeader(k,v){this.headers[k]=v;}, status(n){this.code=n;return this;}, json(v){this.body=v;return this;} }; }
const valid = { method:"POST", headers:{"content-type":"application/json",authorization:"Bearer test"}, body:{} };
const user = {id:"test-user",email_confirmed_at:"2026-01-01"};
for (const [name,req,deps,expected] of [
 ["method",{...valid,method:"GET"},{},405],
 ["content type",{...valid,headers:{}},{},415],
 ["missing token",{...valid,headers:{"content-type":"application/json"}},{},401],
 ["invalid token",valid,{verify:async()=>null},401],
 ["unverified",valid,{verify:async()=>({id:"test"})},403],
 ["oversize",{...valid,body:{x:"x".repeat(270000)}},{},413],
 ["quota exhausted",valid,{verify:async()=>user,consume:async()=>false},429],
 ["quota unavailable",valid,{verify:async()=>user,consume:async()=>{throw Error("offline");}},503],
 ["valid",valid,{verify:async()=>user,consume:async(id)=>id===user.id},200]
]) test(name,async()=>{const res=response();assert.equal(await protectAi(req,res,deps),expected===200);assert.equal(res.code,expected);assert.equal(res.headers["Cache-Control"],"no-store");});
