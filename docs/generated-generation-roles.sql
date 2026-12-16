begin;
create role codlumi_generation_api nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create role codlumi_generation_worker nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant usage on schema codlumi_private to codlumi_generation_api,codlumi_generation_worker;
revoke all on codlumi_private.generation_jobs,codlumi_private.generated_artifacts from codlumi_generation_api,codlumi_generation_worker;
-- Production admission and execution remain disabled.
-- Apply the following grants only in an explicitly approved release migration,
-- after trusted authentication, isolated execution and integration tests pass.
-- grant execute on function codlumi_private.admit_generation(uuid,text),codlumi_private.generation_status(uuid,uuid) to codlumi_generation_api;
-- grant execute on function codlumi_private.claim_generation(),codlumi_private.expire_generation(),codlumi_private.fail_generation(uuid,uuid),codlumi_private.publish_generation(uuid,uuid,jsonb,jsonb,jsonb,jsonb) to codlumi_generation_worker;
commit;
