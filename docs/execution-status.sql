begin;
create function codlumi_private.execution_status(p_user uuid,p_job uuid)
returns table(id uuid,status text,result jsonb,created_at timestamptz)
language sql security definer set search_path = '' as $status_body$
 select j.id,j.status,j.result,j.created_at
 from codlumi_private.execution_jobs j
 where j.user_id=p_user and j.id=p_job;
$status_body$;
revoke all on function codlumi_private.execution_status(uuid,uuid) from public,anon,authenticated;
grant execute on function codlumi_private.execution_status(uuid,uuid) to codlumi_execution_submitter;
commit;
