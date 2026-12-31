begin;
create function codlumi_private.admit_interview(p_user uuid,p_mode text,p_type text,p_context jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare s codlumi_private.interview_sessions%rowtype;
begin
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'Unsupported isolation'; end if;
 perform pg_catalog.pg_advisory_xact_lock(193721,3);
 update codlumi_private.interview_sessions set status='expired',context='{}',question=null,operation_id=null,answers='[]'
 where user_id=p_user and status in ('starting','ready','evaluating') and expires_at<=clock_timestamp();
 if exists(select 1 from codlumi_private.interview_sessions where user_id=p_user and status in ('starting','ready','evaluating')) then return null; end if;
 if (select count(*) from codlumi_private.interview_sessions where user_id=p_user and created_at>clock_timestamp()-interval '24 hours')>=3 then return null; end if;
 if (select count(*) from codlumi_private.interview_sessions where created_at>clock_timestamp()-interval '24 hours')>=30 then return null; end if;
 insert into codlumi_private.interview_sessions(user_id,mode,interview_type,context,operation_id)
 values(p_user,p_mode,p_type,p_context,gen_random_uuid()) returning * into s;
 return jsonb_build_object('id',s.id,'operationId',s.operation_id);
end $$;
create function codlumi_private.reserve_interview_answer(p_user uuid,p_id uuid,p_number integer)
returns jsonb language sql security invoker set search_path='' as $$
 update codlumi_private.interview_sessions set status='evaluating',operation_id=gen_random_uuid()
 where user_id=p_user and id=p_id and status='ready' and expires_at>clock_timestamp()
 and p_number=jsonb_array_length(answers)+1
 returning jsonb_build_object('operationId',operation_id,'context',context,'question',question,'answers',answers,'mode',mode,'interviewType',interview_type);
$$;
revoke all on function codlumi_private.admit_interview(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
revoke all on function codlumi_private.reserve_interview_answer(uuid,uuid,integer) from public,anon,authenticated,service_role;
commit;
