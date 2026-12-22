begin;
-- Apply only in disposable database until worker compatibility is verified.
alter table codlumi_private.generated_artifacts
  add constraint generated_artifact_owner_unique unique (id,user_id);
alter table codlumi_private.execution_jobs
  add column artifact_id uuid,
  alter column assessment_id drop not null,
  add constraint execution_artifact_owner_fk foreign key (artifact_id,user_id)
    references codlumi_private.generated_artifacts(id,user_id) on delete cascade,
  add constraint execution_project_kind check (
    (assessment_id is not null and assessment_id = 1 and artifact_id is null)
    or (assessment_id is null and artifact_id is not null)
  );
-- Keep generated admissions disabled until the compatible worker is installed.
alter table codlumi_private.execution_jobs
  add constraint execution_generated_release_gate check (artifact_id is null);
commit;
