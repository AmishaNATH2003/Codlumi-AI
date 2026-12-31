// Input must come from the authenticated, server-written activity ledger.
// Static AI reviews are not runtime-tested results.
export function calculateVerifiedStats(records){
 const latest=new Map();
 const proofs=new Set();
 let attempts=0;
 for(const record of records){
  if(record?.kind!=="assessment"||typeof record.proof_id!=="string"||typeof record.subject_id!=="string"||!Number.isInteger(record.score)||record.score<0||record.score>100)continue;
  const time=Date.parse(record.completed_at);
  if(!Number.isFinite(time)||proofs.has(record.proof_id))continue;
  proofs.add(record.proof_id);
  attempts++;
  const previous=latest.get(record.subject_id);
  if(!previous||time>previous.time||(time===previous.time&&record.proof_id>previous.id)){
   latest.set(record.subject_id,{time,id:record.proof_id,score:record.score});
  }
 }
 const scores=[...latest.values()].map(record=>record.score);
 return {attempts,uniqueAssessments:scores.length,averageScore:scores.length?Math.round(scores.reduce((sum,score)=>sum+score,0)/scores.length):null};
}
