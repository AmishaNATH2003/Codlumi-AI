begin;
create function codlumi_private.interview_status(p_user uuid,p_id uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select jsonb_build_object('id',id,'status',case when status in ('starting','ready','evaluating') and expires_at<=clock_timestamp() then 'expired' else status end,
 'question',case when status='ready' and expires_at>clock_timestamp() then question else null end,
 'questionsAnswered',jsonb_array_length(answers),'expiresAt',expires_at,
 'score',(select a.score from public.codlumi_verified_activity a where a.proof_id=s.id and a.user_id=p_user and a.kind='interview'))
 from codlumi_private.interview_sessions s where user_id=p_user and id=p_id;
$$;
create function codlumi_private.cancel_interview(p_user uuid,p_id uuid)
returns boolean language sql security invoker set search_path='' as $$
 with changed as (
 update codlumi_private.interview_sessions set status='failed',context='{}',answers='[]',question=null,operation_id=null
 where user_id=p_user and id=p_id and status in ('starting','ready','evaluating') returning id)
 select exists(select 1 from changed);
$$;
create function codlumi_private.cleanup_interviews()
returns integer language plpgsql security invoker set search_path='' as $$
declare expired_count integer;
begin
 update codlumi_private.interview_sessions set status='expired',context='{}',answers='[]',question=null,operation_id=null
 where status in ('starting','ready','evaluating') and expires_at<=clock_timestamp();
 get diagnostics expired_count=row_count;
 -- Retain admission history for rolling quotas; remove session transcripts after seven days.
 -- Verified completion records are independent of session storage.
 delete from codlumi_private.interview_sessions where status in ('completed','expired','failed') and created_at<clock_timestamp()-interval '7 days';
 return expired_count;
end $$;
revoke all on function codlumi_private.interview_status(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function codlumi_private.cancel_interview(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function codlumi_private.cleanup_interviews() from public,anon,authenticated,service_role;
commit;
