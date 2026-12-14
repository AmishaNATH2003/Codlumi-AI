begin;
create role codlumi_artifact_publisher nologin noinherit nocreatedb nocreaterole nosuperuser noreplication nobypassrls;
grant usage on schema codlumi_private to codlumi_artifact_publisher;
grant insert (user_id, version, artifact, manifest, verification) on codlumi_private.generated_artifacts to codlumi_artifact_publisher;
grant select (id) on codlumi_private.generated_artifacts to codlumi_artifact_publisher;
create policy artifact_publisher_insert on codlumi_private.generated_artifacts
  for insert to codlumi_artifact_publisher with check (true);
-- INSERT RETURNING requires SELECT visibility. Only the opaque ID column is granted.
create policy artifact_publisher_ids on codlumi_private.generated_artifacts
  for select to codlumi_artifact_publisher using (true);
-- Trusted server role, not a browser identity. No login or membership provisioned.
commit;
