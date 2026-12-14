\set ON_ERROR_STOP on
-- LOCAL disposable PostgreSQL only. Never run against Supabase.
\if :{?local_test}
\else
\echo 'Missing local_test acknowledgement'
\quit 1
\endif
begin;
do $$
begin
 if current_user <> 'postgres' or to_regclass('auth.users') is null then
  raise exception 'Expected disposable PostgreSQL test database with auth.users';
 end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then
  create role service_role nologin;
 end if;
end $$;
create function pg_temp.ensure_local_uid() returns void language plpgsql as $body$
begin
 if to_regprocedure('auth.uid()') is null then
 execute $ddl$create function auth.uid() returns uuid language sql stable as $fn$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
 $fn$$ddl$;
 end if;
end $body$;
select pg_temp.ensure_local_uid();
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;
commit;
select to_regclass('public.codlumi_verified_activity') is null as needs_activity,
 to_regclass('codlumi_private.interview_sessions') is null as needs_sessions,
 to_regprocedure('codlumi_private.admit_interview(uuid,text,text,jsonb)') is null as needs_admission,
 to_regprocedure('codlumi_private.ready_interview(uuid,uuid,uuid,text)') is null as needs_evaluation
\gset
\if :needs_activity
\ir ../docs/activity-setup.sql
\endif
\if :needs_sessions
\ir ../docs/interview-sessions.sql
\endif
\if :needs_admission
\ir ../docs/interview-admission.sql
\endif
\if :needs_evaluation
\ir ../docs/interview-evaluation.sql
\endif
\echo CODLUMI_INTERVIEW_LOCAL_SETUP_FINISHED
