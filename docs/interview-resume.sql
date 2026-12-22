begin;
create or replace function codlumi_private.interview_status(p_user uuid,p_id uuid)
returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('id',id,'status',case when status in ('starting','ready','evaluating') and expires_at<=clock_timestamp() then 'expired' else status end,
 'question',case when status='ready' and expires_at>clock_timestamp() then question else null end,
 'questionsAnswered',jsonb_array_length(answers),'expiresAt',expires_at,
 'mode',mode,'interviewType',interview_type,
 'history',case when status='completed' or (status='ready' and expires_at>clock_timestamp()) then answers else '[]'::jsonb end,
 'score',(select a.score from public.codlumi_verified_activity a where a.proof_id=s.id and a.user_id=p_user and a.kind='interview'))
 from codlumi_private.interview_sessions s where user_id=p_user and id=p_id;
$$;
create function codlumi_private.active_interview(p_user uuid)
returns jsonb language sql security definer set search_path='' as $$
 select codlumi_private.interview_status(p_user,s.id)
 from codlumi_private.interview_sessions s
 where s.user_id=p_user and s.status in ('starting','ready','evaluating') and s.expires_at>clock_timestamp()
 order by s.created_at desc limit 1;
$$;
alter function codlumi_private.active_interview(uuid) owner to codlumi_interview_owner;
revoke all on function codlumi_private.active_interview(uuid) from public,anon,authenticated,service_role;
grant execute on function codlumi_private.active_interview(uuid) to codlumi_interview_api;
commit;
