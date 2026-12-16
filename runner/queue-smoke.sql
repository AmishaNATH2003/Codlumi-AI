\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key);
insert into auth.users values ('00000000-0000-0000-0000-000000000001');
\i /repo/docs/execution-queue.sql
\i /repo/docs/execution-worker-role.sql
insert into codlumi_private.execution_jobs(user_id,assessment_id,files)
values ('00000000-0000-0000-0000-000000000001',1,'{"UserService.java":"fixture"}');
do $$
begin
 if has_schema_privilege('authenticated','codlumi_private','USAGE') or
 has_schema_privilege('anon','codlumi_private','USAGE') or
 has_table_privilege('codlumi_execution_worker','auth.users','SELECT') or
 has_table_privilege('codlumi_execution_worker','codlumi_private.execution_jobs','INSERT') or
 has_table_privilege('codlumi_execution_worker','codlumi_private.execution_jobs','DELETE')
 then raise exception 'Unexpected permission'; end if;
end $$;
set role codlumi_execution_worker;
do $$
declare j codlumi_private.execution_jobs;
begin
 select * into strict j from codlumi_private.claim_execution_job();
 if j.status <> 'running' or j.lease_id is null then raise exception 'Claim failed'; end if;
 if exists(select 1 from codlumi_private.claim_execution_job()) then raise exception 'Duplicate claim'; end if;
 if codlumi_private.finish_execution_job(j.id,gen_random_uuid(),'{}') then raise exception 'Invalid lease accepted'; end if;
 if not codlumi_private.finish_execution_job(j.id,j.lease_id,'{"passed":4}') then raise exception 'Finish failed'; end if;
 if codlumi_private.finish_execution_job(j.id,j.lease_id,'{}') then raise exception 'Replay accepted'; end if;
 if not exists(select 1 from codlumi_private.execution_jobs where id=j.id and status='completed' and files='{}'::jsonb) then raise exception 'Cleanup failed'; end if;
end $$;
reset role;
select 'CODLUMI_QUEUE_SMOKE_PASSED' as result;
