const valid = (v,max) => typeof v === 'string' && v.trim().length>0 && v.length<=max;
const uuid = v => typeof v==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const list = v => Array.isArray(v) && v.length<=8 && v.every(x=>valid(x,500));
export function createInterviewWorkflow({repository,generate}) {
  async function operation(user,id,op,work) {
    try { return await work(); }
    catch(error) {
      try { await repository.fail(user,id,op); } catch { /* Expiry remains the fallback. */ }
      throw error;
    }
  }
  return {
    async start(user,assessment) {
      if (!uuid(user) || !assessment || typeof assessment!=='object' || Array.isArray(assessment)) throw new Error('Invalid interview request');
      const mode=assessment.mode||'assignment', type=assessment.interviewType||'technical';
      if (!['assignment','resume'].includes(mode)||!['technical','hr','mixed'].includes(type)) throw new Error('Invalid interview request');
      const limits=mode==='resume'?{targetRole:120,resumeText:12000}:{title:200,description:4000,codeSummary:10000};
      const context={mode,interviewType:type};
      for(const [key,max] of Object.entries(limits)) {
        const value=assessment[key]??'';
        if(typeof value!=='string'||value.length>max) throw new Error('Invalid interview context');
        context[key]=value;
      }
      if(mode==='resume'&&(!context.targetRole.trim()||context.resumeText.trim().length<50)) throw new Error('Invalid resume context');
      const session=await repository.admit(user,mode,type,context);
      if(!session) return null;
      return operation(user,session.id,session.operationId,async()=>{
        const result=await generate({action:'start',context});
        if(!valid(result?.question,1000)) throw new Error('Invalid AI question');
        if(!await repository.ready(user,session.id,session.operationId,result.question)) throw new Error('Session unavailable');
        return {sessionId:session.id,question:result.question,questionsAnswered:0};
      });
    },
    async answer(user,id,number,answer) {
      if(!uuid(user)||!uuid(id)||!Number.isInteger(number)||number<1||number>5||!valid(answer,5000)) throw new Error('Invalid interview answer');
      const reserved=await repository.reserve(user,id,number);
      if(!reserved) return null;
      return operation(user,id,reserved.operationId,async()=>{
        const result=await generate({action:'answer',context:reserved.context,question:reserved.question,history:reserved.answers.map(({question,answer})=>({question,answer})),answer,questionNumber:reserved.answers.length+1});
        if(!Number.isInteger(result?.score)||result.score<0||result.score>100||!valid(result.feedback,4000)||!list(result.strengths)||!list(result.improvements)||(number<5&&!valid(result.nextQuestion,1000))) throw new Error('Invalid AI evaluation');
        const next=number===5?null:result.nextQuestion;
        const recorded=await repository.record(user,id,reserved.operationId,answer,result.score,result.feedback,next);
        if(!recorded) throw new Error('Session unavailable');
        return {sessionId:id,score:result.score,feedback:result.feedback,strengths:result.strengths,improvements:result.improvements,nextQuestion:next,completed:recorded.completed,questionsAnswered:recorded.questionsAnswered,finalScore:recorded.completed?recorded.score:null,evaluationType:'ai-interview-review'};
      });
    }
  };
}
