begin;
create function codlumi_private.read_generated_grading_manifest(p_job uuid,p_lease uuid)
returns jsonb language sql volatile security definer set search_path = ''
as $grading_access$
 select a.manifest
 from codlumi_private.execution_jobs j
 join codlumi_private.generated_artifacts a on a.id=j.artifact_id and a.user_id=j.user_id
 where j.id=p_job and j.lease_id=p_lease and j.status='running'
 and j.lease_until>pg_catalog.clock_timestamp() and a.version=1
$grading_access$;
revoke all on function codlumi_private.read_generated_grading_manifest(uuid,uuid) from public,anon,authenticated;
-- Grant to the compatible trusted worker only at release; no direct artifact table access.
commit;
