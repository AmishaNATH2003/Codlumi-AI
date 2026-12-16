begin;
create function codlumi_private.ready_interview(p_user uuid,p_id uuid,p_operation uuid,p_question text)
returns boolean language sql security invoker set search_path='' as $$
 with changed as (
 update codlumi_private.interview_sessions set status='ready',question=p_question,operation_id=null
 where user_id=p_user and id=p_id and operation_id=p_operation and status='starting'
 and expires_at>clock_timestamp() and char_length(trim(p_question)) between 1 and 1000
 and char_length(p_question)<=1000 returning id)
 select exists(select 1 from changed);
$$;
create function codlumi_private.record_interview_answer(p_user uuid,p_id uuid,p_operation uuid,p_answer text,p_score integer,p_feedback text,p_next text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare s codlumi_private.interview_sessions%rowtype;
declare n integer;
declare final_score integer;
begin
 if p_answer is null or char_length(trim(p_answer))=0 or char_length(p_answer)>5000
 or p_score is null or p_score not between 0 and 100
 or p_feedback is null or char_length(p_feedback) not between 1 and 4000 then raise exception 'Invalid evaluation'; end if;
 select * into s from codlumi_private.interview_sessions
 where user_id=p_user and id=p_id and operation_id=p_operation and status='evaluating' and expires_at>clock_timestamp() for update;
 if not found then return null; end if;
 n:=jsonb_array_length(s.answers)+1;
 if n<5 and (p_next is null or char_length(trim(p_next))=0 or char_length(p_next)>1000) then raise exception 'Invalid next question'; end if;
 s.answers:=s.answers||jsonb_build_array(jsonb_build_object('question',s.question,'answer',p_answer,'score',p_score,'feedback',p_feedback));
 if n=5 then
 select round(avg((item->>'score')::integer))::integer into final_score from jsonb_array_elements(s.answers) as item;
 update codlumi_private.interview_sessions set status='completed',answers=s.answers,context='{}',question=null,operation_id=null where id=s.id;
 insert into public.codlumi_verified_activity(proof_id,user_id,kind,subject_id,score) values(s.id,p_user,'interview',s.id::text,final_score);
 return jsonb_build_object('completed',true,'score',final_score,'questionsAnswered',n);
 end if;
 update codlumi_private.interview_sessions set status='ready',answers=s.answers,question=p_next,operation_id=null where id=s.id;
 return jsonb_build_object('completed',false,'questionsAnswered',n,'nextQuestion',p_next);
end $$;
create function codlumi_private.fail_interview_operation(p_user uuid,p_id uuid,p_operation uuid)
returns boolean language sql security invoker set search_path='' as $$
 with changed as (
 update codlumi_private.interview_sessions set status='failed',context='{}',answers='[]',question=null,operation_id=null
 where user_id=p_user and id=p_id and operation_id=p_operation and status in ('starting','evaluating') returning id)
 select exists(select 1 from changed);
$$;
revoke all on function codlumi_private.ready_interview(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
revoke all on function codlumi_private.record_interview_answer(uuid,uuid,uuid,text,integer,text,text) from public,anon,authenticated,service_role;
revoke all on function codlumi_private.fail_interview_operation(uuid,uuid,uuid) from public,anon,authenticated,service_role;
commit;
