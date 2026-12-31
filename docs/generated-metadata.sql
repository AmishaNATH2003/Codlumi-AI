begin;
alter table codlumi_private.generated_artifacts add column metadata jsonb
 check (metadata is null or (jsonb_typeof(metadata)='object' and octet_length(metadata::text)<=16000));
grant insert(metadata) on codlumi_private.generated_artifacts to codlumi_artifact_publisher;
create or replace function codlumi_private.read_generated_artifact(p_user uuid,p_id uuid)
returns jsonb language sql stable security definer set search_path=''
as $read$
 select pg_catalog.jsonb_build_object(
 'id',a.id,'runtime',a.artifact->>'runtime','files',a.artifact->'starterFiles',
 'startingFile',(a.manifest->>'entryClass')||'.java',
 'tests',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',t->>'id','description',t->>'description')) from pg_catalog.jsonb_array_elements(a.artifact->'tests') t))
 || case when a.metadata is null then '{}'::jsonb else pg_catalog.jsonb_build_object(
 'title',a.metadata->'title','description',a.metadata->'description','instructions',a.metadata->'instructions','technology',a.metadata->'technology','difficulty',a.metadata->'difficulty') end
 from codlumi_private.generated_artifacts a where a.user_id=p_user and a.id=p_id
$read$;
commit;
