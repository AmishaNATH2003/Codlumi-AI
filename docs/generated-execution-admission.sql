begin;
create function codlumi_private.admit_generated_execution(p_user uuid,p_artifact uuid,p_files jsonb)
returns uuid language plpgsql security definer set search_path = '' as $generated_admission$
declare starter jsonb; new_id uuid;
begin
 if current_setting('transaction_isolation') <> 'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 if p_user is null or p_artifact is null or p_files is null or jsonb_typeof(p_files)<>'object'
 or octet_length(p_files::text)>100000 then raise exception 'Invalid submission'; end if;
 select artifact->'starterFiles' into starter from codlumi_private.generated_artifacts
 where id=p_artifact and user_id=p_user;
 if starter is null then raise exception 'Assessment not found'; end if;
 if exists(select 1 from jsonb_each(p_files) f where not (starter ? f.key)
 or jsonb_typeof(f.value)<>'string' or length(f.value #>> '{}')>12000)
 or exists(select 1 from jsonb_object_keys(starter) k where not (p_files ? k))
 then raise exception 'Invalid submission'; end if;
 perform pg_advisory_xact_lock(193721,1);
 if exists(select 1 from codlumi_private.execution_jobs where user_id=p_user and status in ('queued','running')) then raise exception 'Active execution exists'; end if;
 if (select count(*) from codlumi_private.execution_jobs where user_id=p_user and created_at>now()-interval '1 minute')>=3 then raise exception 'Submission limit reached'; end if;
 if (select count(*) from codlumi_private.execution_jobs where status in ('queued','running'))>=20 then raise exception 'Queue capacity reached'; end if;
 insert into codlumi_private.execution_jobs(user_id,assessment_id,artifact_id,files)
 values(p_user,null,p_artifact,p_files) returning id into new_id;
 return new_id;
end;
$generated_admission$;
revoke all on function codlumi_private.admit_generated_execution(uuid,uuid,jsonb) from public,anon,authenticated;
-- No execute grant until worker compatibility and release gates are verified.
commit;
