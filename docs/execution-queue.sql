-- Review and test in a non-production database before applying.
begin;
create schema if not exists codlumi_private;
revoke all on schema codlumi_private from public, anon, authenticated;
create table codlumi_private.execution_jobs (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 assessment_id integer not null check (assessment_id = 1),
 files jsonb not null check (jsonb_typeof(files) = 'object' and octet_length(files::text) <= 100000),
 status text not null default 'queued' check (status in ('queued','running','completed','failed')),
 created_at timestamptz not null default now(),
 lease_id uuid,
 lease_until timestamptz,
 result jsonb,
 check ((status = 'running' and lease_id is not null and lease_until is not null) or (status <> 'running' and lease_id is null and lease_until is null))
);
alter table codlumi_private.execution_jobs enable row level security;
revoke all on codlumi_private.execution_jobs from public, anon, authenticated;
create unique index execution_one_active_per_user on codlumi_private.execution_jobs(user_id) where status in ('queued','running');
create index execution_pending on codlumi_private.execution_jobs(created_at) where status = 'queued';
-- Invoker only: a dedicated worker role and restricted grants must be provisioned separately.
create function codlumi_private.claim_execution_job()
returns setof codlumi_private.execution_jobs
language sql security invoker set search_path = '' as $queue_body$
 update codlumi_private.execution_jobs j
 set status = 'running', lease_id = gen_random_uuid(), lease_until = now() + interval '180 seconds'
 where j.id = (select q.id from codlumi_private.execution_jobs q where q.status = 'queued' and q.created_at > now() - interval '5 minutes' order by q.created_at, q.id for update skip locked limit 1)
 returning j.*;
$queue_body$;
revoke all on function codlumi_private.claim_execution_job() from public, anon, authenticated;
-- Terminal results are accepted only from the current, unexpired lease.
create function codlumi_private.finish_execution_job(p_id uuid, p_lease uuid, p_result jsonb)
returns boolean language sql security invoker set search_path = '' as $queue_body$
 with finished as (
 update codlumi_private.execution_jobs
 set status = 'completed', result = p_result, lease_id = null, lease_until = null, files = '{}'::jsonb
 where id = p_id and status = 'running' and lease_id = p_lease and lease_until > now()
 and jsonb_typeof(p_result) = 'object' and octet_length(p_result::text) <= 65536
 returning id
 ) select exists(select 1 from finished);
$queue_body$;
revoke all on function codlumi_private.finish_execution_job(uuid,uuid,jsonb) from public, anon, authenticated;

-- Expired jobs fail closed rather than silently running twice.
create function codlumi_private.expire_execution_jobs()
returns bigint language sql security invoker set search_path = '' as $queue_body$
 with expired as (
 update codlumi_private.execution_jobs
 set status = 'failed', lease_id = null, lease_until = null,
 result = '{"error":"Execution lease expired"}'::jsonb, files = '{}'::jsonb
 where (status = 'running' and lease_until <= now())
 or (status = 'queued' and created_at <= now() - interval '5 minutes')
 returning id
 ) select count(*) from expired;
$queue_body$;
revoke all on function codlumi_private.expire_execution_jobs() from public, anon, authenticated;
commit;
