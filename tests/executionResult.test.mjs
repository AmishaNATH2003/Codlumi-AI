import {test} from "node:test";
import assert from "node:assert/strict";
import {validateExecutionResult as validate} from "../server/executionResult.mjs";
test("scores trusted test outcomes",()=>assert.deepEqual(validate({tests:[{id:"a",status:"passed"},{id:"b",status:"failed"}]},["a","b"]),{passed:1,total:2,correctness:50,testsExecuted:true}));
test("rejects incomplete, duplicate and unknown tests",()=>{for(const tests of [[{id:"a",status:"passed"}],[{id:"a",status:"passed"},{id:"a",status:"passed"}],[{id:"a",status:"passed"},{id:"c",status:"passed"}]])assert.throws(()=>validate({tests},["a","b"]));});
test("compilation failure never counts as executed",()=>assert.deepEqual(validate({tests:[{id:"a",status:"compile_error"}]},["a"]),{passed:0,total:1,correctness:0,testsExecuted:false}));
test("rejects invalid status and empty manifest",()=>{assert.throws(()=>validate({tests:[{id:"a",status:"success"}]},["a"]));assert.throws(()=>validate({tests:[]},[]));});
