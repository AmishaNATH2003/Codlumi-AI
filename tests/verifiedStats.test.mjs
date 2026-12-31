import test from "node:test";
import assert from "node:assert/strict";
import {calculateVerifiedStats} from "../src/lib/verifiedStats.mjs";
const row=(id,subject,score,date="2026-12-01")=>({proof_id:id,subject_id:subject,score,completed_at:date,kind:"assessment"});
test("empty verified history has no score",()=>assert.deepEqual(calculateVerifiedStats([]),{attempts:0,uniqueAssessments:0,averageScore:null}));
test("latest score per assessment without inflated completion counts",()=>{
 const old=row("a","1",20),recent=row("b","1",80,"2026-12-02");
 assert.deepEqual(calculateVerifiedStats([recent,old,recent,row("c","2",100)]),{attempts:3,uniqueAssessments:2,averageScore:90});
});
test("invalid records and interview scores are excluded",()=>{
 assert.deepEqual(calculateVerifiedStats([null,row("a","1",101),row("b","2",30,"invalid"),{...row("c","3",90),kind:"interview"}]),{attempts:0,uniqueAssessments:0,averageScore:null});
});
