begin;
do $$
begin
 if not exists(select 1 from pg_roles where rolname='codlumi_interview_api') then
 create role codlumi_interview_api nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
 end if;
 if not exists(select 1 from pg_roles where rolname='codlumi_interview_maintenance') then
 create role codlumi_interview_maintenance nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
 end if;
end $$;
grant usage on schema codlumi_private to codlumi_interview_api,codlumi_interview_maintenance;
-- Functions remain invoker until dedicated function ownership is audited.
-- Do not grant direct table access or provision login credentials yet.
-- Release gates: dedicated function owner, explicit execute grants,
-- cross-user isolation tests, verified API authentication and TLS.
revoke all on codlumi_private.interview_sessions from codlumi_interview_api,codlumi_interview_maintenance;
revoke all on function codlumi_private.cleanup_interviews() from codlumi_interview_api;
commit;
