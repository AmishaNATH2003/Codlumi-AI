-- Development-only preparation. Apply first in a disposable database.
-- Requires generated-queue-extension, generated-execution-admission, and worker-role SQL.
-- Intentionally NO public release, NO admission grant, NO gate removal.
begin;

alter table codlumi_private.execution_jobs
  add column job_kind text not null default 'tests' check (job_kind in ('tests','console')),
  add column stdin text not null default '' check (length(stdin)<=4096 and octet_length(stdin)<=16384),
  add constraint execution_console_project check (job_kind='tests' or (artifact_id is not null and assessment_id is null)),
  add constraint execution_test_input_empty check (job_kind='console' or stdin=''),
  add constraint execution_console_release_gate check (job_kind='tests');

create function codlumi_private.admit_generated_console(p_user uuid,p_artifact uuid,p_files jsonb,p_stdin text)
returns uuid language plpgsql security definer set search_path = '' as $console_admission$
declare starter jsonb; new_id uuid;
begin
 if current_setting('transaction_isolation') <> 'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 if p_user is null or p_artifact is null or p_files is null or jsonb_typeof(p_files)<>'object'
 or octet_length(p_files::text)>100000 or p_stdin is null or length(p_stdin)>4096 or octet_length(p_stdin)>16384 then raise exception 'Invalid submission'; end if;
 select artifact->'starterFiles' into starter from codlumi_private.generated_artifacts
 where id=p_artifact and user_id=p_user and version=1 and artifact->>'runtime'='java21';
 if starter is null then raise exception 'Assessment not found'; end if;
 if exists(select 1 from jsonb_each(p_files) f where not (starter ? f.key)
 or jsonb_typeof(f.value)<>'string' or length(f.value #>> '{}')>12000)
 or exists(select 1 from jsonb_object_keys(starter) k where not (p_files ? k))
 then raise exception 'Invalid submission'; end if;
 perform pg_advisory_xact_lock(193721,1);
 if exists(select 1 from codlumi_private.execution_jobs where user_id=p_user and status in ('queued','running')) then raise exception 'Active execution exists'; end if;
 if (select count(*) from codlumi_private.execution_jobs where user_id=p_user and created_at>now()-interval '1 minute')>=3 then raise exception 'Submission limit reached'; end if;
 if (select count(*) from codlumi_private.execution_jobs where status in ('queued','running'))>=20 then raise exception 'Queue capacity reached'; end if;
 insert into codlumi_private.execution_jobs(user_id,assessment_id,artifact_id,files,job_kind,stdin)
 values(p_user,null,p_artifact,p_files,'console',p_stdin) returning id into new_id;
 return new_id;
end;
$console_admission$;
revoke all on function codlumi_private.admit_generated_console(uuid,uuid,jsonb,text) from public,anon,authenticated,codlumi_execution_submitter;

-- Retain the existing lease and bounded-result requirements and scrub user input
-- along with source when a job finishes or expires.
grant update (stdin) on codlumi_private.execution_jobs to codlumi_execution_worker;
create or replace function codlumi_private.finish_execution_job(p_id uuid, p_lease uuid, p_result jsonb)
returns boolean language sql security invoker set search_path = '' as $queue_body$
 with finished as (
 update codlumi_private.execution_jobs
 set status='completed', result=p_result, lease_id=null, lease_until=null, files='{}'::jsonb, stdin=''
 where id=p_id and status='running' and lease_id=p_lease and lease_until>now()
 and jsonb_typeof(p_result)='object' and octet_length(p_result::text)<=65536
 returning id
 ) select exists(select 1 from finished);
$queue_body$;
create or replace function codlumi_private.expire_execution_jobs()
returns bigint language sql security invoker set search_path = '' as $queue_body$
 with expired as (
 update codlumi_private.execution_jobs
 set status='failed', lease_id=null, lease_until=null, result='{"error":"Execution lease expired"}'::jsonb, files='{}'::jsonb, stdin=''
 where (status='running' and lease_until<=now())
 or (status='queued' and created_at<=now()-interval '5 minutes')
 returning id
 ) select count(*) from expired;
$queue_body$;

commit;
