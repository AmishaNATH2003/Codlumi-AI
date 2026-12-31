\set ON_ERROR_STOP on
begin;
do $$
declare
 u uuid:=gen_random_uuid();
 other_user uuid:=gen_random_uuid();
 s jsonb;
 r jsonb;
 result jsonb;
 sid uuid;
 op uuid;
 i integer;
begin
 insert into auth.users(id) values(u),(other_user);
 s:=codlumi_private.admit_interview(u,'assignment','technical','{"title":"Trusted fixture"}');
 if s is null then raise exception 'Admission unavailable; check local quota'; end if;
 sid:=(s->>'id')::uuid;
 op:=(s->>'operationId')::uuid;
 if codlumi_private.admit_interview(u,'assignment','technical','{}') is not null then raise exception 'Duplicate admission'; end if;
 if codlumi_private.ready_interview(other_user,sid,op,'Question') then raise exception 'Ownership failure'; end if;
 if not codlumi_private.ready_interview(u,sid,op,'Question 1') then raise exception 'Start failed'; end if;
 for i in 1..5 loop
  if codlumi_private.reserve_interview_answer(other_user,sid,i) is not null then raise exception 'Ownership failure'; end if;
  if codlumi_private.reserve_interview_answer(u,sid,i+1) is not null then raise exception 'Sequence failure'; end if;
  r:=codlumi_private.reserve_interview_answer(u,sid,i);
  if r is null then raise exception 'Reservation failed'; end if;
  op:=(r->>'operationId')::uuid;
  if codlumi_private.reserve_interview_answer(u,sid,i) is not null then raise exception 'Duplicate reservation'; end if;
  result:=codlumi_private.record_interview_answer(u,sid,op,'Trusted answer',50+i*10,'Feedback',case when i<5 then 'Next question' else null end);
  if result is null then raise exception 'Evaluation failed'; end if;
  if codlumi_private.record_interview_answer(u,sid,op,'Replay',100,'Feedback','Next') is not null then raise exception 'Replay accepted'; end if;
 end loop;
 if (result->>'score')::integer is distinct from 80 then raise exception 'Incorrect average'; end if;
 if not exists(select 1 from public.codlumi_verified_activity where proof_id=sid and user_id=u and kind='interview' and score=80) then raise exception 'Missing verified completion'; end if;
 if not exists(select 1 from codlumi_private.interview_sessions where id=sid and status='completed' and context='{}' and question is null) then raise exception 'Terminal state failure'; end if;
 if has_table_privilege('authenticated','codlumi_private.interview_sessions','SELECT') or has_function_privilege('authenticated','codlumi_private.reserve_interview_answer(uuid,uuid,integer)','EXECUTE') then raise exception 'Browser privileges exposed'; end if;
end $$;
rollback;
\echo CODLUMI_INTERVIEW_LIFECYCLE_PASSED
