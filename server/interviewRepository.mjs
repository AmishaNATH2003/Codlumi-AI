export function createInterviewRepository(db) {
  if (typeof db?.query !== 'function') throw new Error('Database required');
  async function call(name, placeholders, values) {
    const result = await db.query(
      'select codlumi_private.' + name + '(' + placeholders + ') as value', values
    );
    if (result.rows.length !== 1) throw new Error('Unexpected interview database response');
    return result.rows[0].value;
  }
  return Object.freeze({
    admit: (user, mode, type, context) => call('admit_interview','$1::uuid,$2::text,$3::text,$4::jsonb',[user,mode,type,JSON.stringify(context)]),
    reserve: (user,id,number) => call('reserve_interview_answer','$1::uuid,$2::uuid,$3::integer',[user,id,number]),
    ready: (user,id,operation,question) => call('ready_interview','$1::uuid,$2::uuid,$3::uuid,$4::text',[user,id,operation,question]),
    record: (user,id,operation,answer,score,feedback,next) => call('record_interview_answer','$1::uuid,$2::uuid,$3::uuid,$4::text,$5::integer,$6::text,$7::text',[user,id,operation,answer,score,feedback,next]),
    fail: (user,id,operation) => call('fail_interview_operation','$1::uuid,$2::uuid,$3::uuid',[user,id,operation]),
    status: (user,id) => call('interview_status','$1::uuid,$2::uuid',[user,id]),
    cancel: (user,id) => call('cancel_interview','$1::uuid,$2::uuid',[user,id])
  });
}
