-- Apply only after execution-queue.sql in an isolated test database.
-- No login or password is provisioned by this script.
begin;
create role codlumi_execution_worker nologin noinherit nocreatedb nocreaterole nosuperuser noreplication nobypassrls;
grant usage on schema codlumi_private to codlumi_execution_worker;
grant select on codlumi_private.execution_jobs to codlumi_execution_worker;
grant update (status, lease_id, lease_until, result, files) on codlumi_private.execution_jobs to codlumi_execution_worker;
create policy worker_read_queue on codlumi_private.execution_jobs for select to codlumi_execution_worker using (true);
create policy worker_update_queue on codlumi_private.execution_jobs for update to codlumi_execution_worker using (status in ('queued','running')) with check (status in ('running','completed','failed'));
grant execute on function codlumi_private.claim_execution_job() to codlumi_execution_worker;
grant execute on function codlumi_private.finish_execution_job(uuid,uuid,jsonb) to codlumi_execution_worker;
grant execute on function codlumi_private.expire_execution_jobs() to codlumi_execution_worker;
-- This trusted control-plane role can update active queue rows directly.
-- Never expose it to candidate processes. Audit inherited PUBLIC privileges
-- across all schemas before provisioning a login. No service-role membership.
commit;
