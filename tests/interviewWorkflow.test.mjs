import test from 'node:test';
import assert from 'node:assert/strict';
import {createInterviewWorkflow} from '../server/interviewWorkflow.mjs';
const user='00000000-0000-4000-8000-000000000001';
const id='00000000-0000-4000-8000-000000000002';
const op='00000000-0000-4000-8000-000000000003';
function fixture(overrides={},generate=async()=>({question:'First question'})){
 const calls=[];
 const repository={
 admit:async()=>({id,operationId:op}),
 ready:async()=>true,
 reserve:async()=>({operationId:op,context:{mode:'assignment'},question:'Stored question',answers:[]}),
 record:async()=>({completed:false,questionsAnswered:1}),
 fail:async(...args)=>{calls.push(args);return true;},
 ...overrides};
 return {workflow:createInterviewWorkflow({repository,generate}),calls};
}
test('start projects context and returns session',async()=>{
 const {workflow}=fixture({},async input=>{
 assert.equal(input.context.extra,undefined);
 assert.equal(input.context.title,'Project');
 return {question:'First question'};
 });
 assert.deepEqual(await workflow.start(user,{title:'Project',extra:'ignored'}),{sessionId:id,question:'First question',questionsAnswered:0});
});
test('invalid resume never reaches admission',async()=>{
 const {workflow}=fixture({admit:async()=>assert.fail('Unexpected admission')});
 await assert.rejects(workflow.start(user,{mode:'resume',resumeText:'short'}),/Invalid resume/);
});
test('denied admission never calls AI',async()=>{
 const {workflow}=fixture({admit:async()=>null},async()=>assert.fail('Unexpected AI'));
 assert.equal(await workflow.start(user,{}),null);
});
test('malformed AI question fails reserved operation',async()=>{
 const {workflow,calls}=fixture({},async()=>({question:' '.repeat(10)}));
 await assert.rejects(workflow.start(user,{}),/Invalid AI question/);
 assert.deepEqual(calls,[[user,id,op]]);
});
test('answer uses authoritative history and question',async()=>{
 const {workflow}=fixture({record:async(...args)=>{
 assert.deepEqual(args,[user,id,op,'Candidate answer',70,'Feedback','Follow-up']);
 return {completed:false,questionsAnswered:1};
 }},async input=>{
 assert.equal(input.question,'Stored question');
 assert.equal(input.questionNumber,1);
 assert.deepEqual(input.history,[]);
 return {score:70,feedback:'Feedback',strengths:[],improvements:[],nextQuestion:'Follow-up'};
 });
 assert.equal((await workflow.answer(user,id,1,'Candidate answer')).nextQuestion,'Follow-up');
});
test('duplicate reservation does not invoke AI',async()=>{
 const {workflow}=fixture({reserve:async()=>null},async()=>assert.fail('Unexpected AI'));
 assert.equal(await workflow.answer(user,id,1,'Answer'),null);
});
test('invalid score never records an answer',async()=>{
 const {workflow,calls}=fixture({record:async()=>assert.fail('Unexpected record')},async()=>({score:101}));
 await assert.rejects(workflow.answer(user,id,1,'Answer'),/Invalid AI evaluation/);
 assert.deepEqual(calls,[[user,id,op]]);
});
test('final score comes from database, not AI',async()=>{
 const {workflow}=fixture({reserve:async()=>({operationId:op,context:{},question:'Final',answers:Array.from({length:4},()=>({question:'Q',answer:'A'}))}),record:async(...args)=>{
 assert.equal(args[6],null);
 return {completed:true,questionsAnswered:5,score:76};
 }},async()=>({score:90,feedback:'Feedback',strengths:[],improvements:[],nextQuestion:'Ignored'}));
 const result=await workflow.answer(user,id,5,'Answer');
 assert.equal(result.finalScore,76);
 assert.equal(result.nextQuestion,null);
});
test('provider failure releases operation',async()=>{
 const {workflow,calls}=fixture({},async()=>{throw new Error('Provider unavailable');});
 await assert.rejects(workflow.answer(user,id,1,'Answer'),/Provider unavailable/);
 assert.deepEqual(calls,[[user,id,op]]);
});
