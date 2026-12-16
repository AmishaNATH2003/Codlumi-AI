begin;
create function codlumi_private.claim_generation()
returns table(id uuid,user_id uuid,difficulty text,lease_id uuid)
language sql security definer set search_path='' as $body$
 update codlumi_private.generation_jobs j
 set status='running',lease_id=gen_random_uuid(),lease_until=clock_timestamp()+interval '6 minutes'
 where j.id=(select q.id from codlumi_private.generation_jobs q where q.status='queued' and q.created_at>clock_timestamp()-interval '10 minutes' order by q.created_at,q.id for update skip locked limit 1)
 returning j.id,j.user_id,j.difficulty,j.lease_id
$body$;
create function codlumi_private.publish_generation(p_job uuid,p_lease uuid,p_metadata jsonb,p_artifact jsonb,p_manifest jsonb,p_verification jsonb)
returns uuid language plpgsql security definer set search_path='' as $body$
declare job codlumi_private.generation_jobs%rowtype; published uuid;
begin
 select * into job from codlumi_private.generation_jobs where id=p_job and lease_id=p_lease and status='running' and lease_until>clock_timestamp() for update;
 if not found then return null; end if;
 if p_metadata is null or jsonb_typeof(p_metadata)<>'object' or p_metadata->>'difficulty' is distinct from job.difficulty or p_metadata->>'technology' is distinct from 'java' then raise exception 'Invalid publication metadata'; end if;
 insert into codlumi_private.generated_artifacts(user_id,version,metadata,artifact,manifest,verification)
 values(job.user_id,1,p_metadata,p_artifact,p_manifest,p_verification) returning id into published;
 update codlumi_private.generation_jobs set status='completed',artifact_id=published,lease_id=null,lease_until=null where id=job.id and lease_until>clock_timestamp();
 if not found then raise exception 'Generation lease expired'; end if;
 return published;
end;
$body$;
create function codlumi_private.fail_generation(p_job uuid,p_lease uuid)
returns boolean language sql security definer set search_path='' as $body$
 with changed as (
 update codlumi_private.generation_jobs set status='failed',lease_id=null,lease_until=null
 where id=p_job and lease_id=p_lease and status='running' and lease_until>clock_timestamp() returning id
 ) select exists(select 1 from changed)
$body$;
create function codlumi_private.expire_generation()
returns bigint language sql security definer set search_path='' as $body$
 with changed as (
 update codlumi_private.generation_jobs set status='failed',lease_id=null,lease_until=null
 where (status='running' and lease_until<=clock_timestamp()) or (status='queued' and created_at<=clock_timestamp()-interval '10 minutes') returning id
 ) select count(*) from changed
$body$;
revoke all on function codlumi_private.claim_generation() from public,anon,authenticated;
revoke all on function codlumi_private.publish_generation(uuid,uuid,jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated;
revoke all on function codlumi_private.fail_generation(uuid,uuid) from public,anon,authenticated;
revoke all on function codlumi_private.expire_generation() from public,anon,authenticated;
-- Trusted worker must independently verify artifacts before publishing.
-- No worker grants until integration and isolation tests pass.
commit;
