import test from "node:test";
import assert from "node:assert/strict";
import { protectExecution } from "../server/security.mjs";
function fixture(){
 const req={method:"POST",headers:{"content-type":"application/json",authorization:"Bearer test-token"},body:{userId:"forged"}};
 const res={code:200,headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(v){this.body=v;return this;}};
 return {req,res};
}
const user={id:"verified-owner",email_confirmed_at:"2026-01-01"};
test("execution uses verified identity without AI quota",async()=>{
 const {req,res}=fixture();
 assert.equal(await protectExecution(req,res,{verify:async()=>user,consume:async()=>{throw new Error("AI quota must not be called");}}),true);
 assert.equal(req.codlumiUserId,user.id);
 assert.equal(res.headers["Cache-Control"],"no-store");
});
for(const [name,identity,code] of [["invalid",null,401],["anonymous",{...user,is_anonymous:true},401],["unverified",{id:user.id},403]]){
 test("rejects "+name+" identity",async()=>{
  const {req,res}=fixture();
  assert.equal(await protectExecution(req,res,{verify:async()=>identity}),false);
  assert.equal(res.code,code);
  assert.equal(req.codlumiUserId,undefined);
 });
}
test("rejects missing bearer token",async()=>{
 const {req,res}=fixture();delete req.headers.authorization;
 assert.equal(await protectExecution(req,res,{verify:async()=>user}),false);
 assert.equal(res.code,401);
});
