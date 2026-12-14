begin;
create role codlumi_artifact_reader nologin noinherit nocreatedb nocreaterole nosuperuser noreplication nobypassrls;
grant usage on schema codlumi_private to codlumi_artifact_reader;
create function codlumi_private.read_generated_artifact(p_user uuid, p_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $artifact_read$
  select pg_catalog.jsonb_build_object(
    'id', a.id,
    'runtime', a.artifact->>'runtime',
    'files', a.artifact->'starterFiles',
    'startingFile', (a.manifest->>'entryClass') || '.java',
    'tests', (select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', t->>'id', 'description', t->>'description'))
              from pg_catalog.jsonb_array_elements(a.artifact->'tests') as t)
  )
  from codlumi_private.generated_artifacts a
  where a.user_id = p_user and a.id = p_id
$artifact_read$;
revoke all on function codlumi_private.read_generated_artifact(uuid,uuid) from public, anon, authenticated;
grant execute on function codlumi_private.read_generated_artifact(uuid,uuid) to codlumi_artifact_reader;
-- Trusted backend only: p_user must be obtained from verified authentication.
-- No direct table access or login is granted.
commit;
