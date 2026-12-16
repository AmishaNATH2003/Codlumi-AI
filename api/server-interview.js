import process from 'node:process';
import {protectAi} from '../server/security.mjs';
import {getInterviewBackend} from '../server/interviewBackend.mjs';
import {createInterviewWorkflow} from '../server/interviewWorkflow.mjs';
import {createInterviewGemini} from '../server/interviewGemini.mjs';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(process.env.SERVER_INTERVIEWS_ENABLED!=='true') return res.status(503).json({error:'Server interviews unavailable'});
  if(!await protectAi(req,res)) return;
  const {action,assessment,sessionId,questionNumber,answer}=req.body;
  if(!['start','answer','status','cancel'].includes(action)||
     (action!=='start'&&!uuid(sessionId))||
     (action==='start'&&(!assessment||typeof assessment!=='object'||Array.isArray(assessment)))||
     (action==='answer'&&(!Number.isInteger(questionNumber)||questionNumber<1||questionNumber>5||typeof answer!=='string'||!answer.trim()||answer.length>5000)))
    return res.status(400).json({error:'Invalid interview request'});
  try{
    const repository=await getInterviewBackend();
    const user=req.codlumiUserId;
    if(action==='status'||action==='cancel'){
      const result=await repository[action](user,sessionId);
      return result?res.status(200).json(action==='cancel'?{cancelled:true}:result):res.status(404).json({error:'Session unavailable'});
    }
    const workflow=createInterviewWorkflow({repository,generate:createInterviewGemini()});
    const result=action==='start'?await workflow.start(user,assessment):await workflow.answer(user,sessionId,questionNumber,answer);
    return result?res.status(200).json(result):res.status(409).json({error:'Interview unavailable or limit reached'});
  }catch(error){
    if(['Invalid interview request','Invalid interview context','Invalid resume context','Invalid interview answer'].includes(error.message)) return res.status(400).json({error:'Invalid interview request'});
    console.error('[Codlumi interview] operation failed');
    return res.status(503).json({error:'Interview temporarily unavailable'});
  }
}
