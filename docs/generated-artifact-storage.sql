begin;
create table codlumi_private.generated_artifacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  version integer not null check (version = 1),
  artifact jsonb not null check (jsonb_typeof(artifact) = 'object' and octet_length(artifact::text) <= 200000),
  manifest jsonb not null check (jsonb_typeof(manifest) = 'object' and octet_length(manifest::text) <= 100000),
  verification jsonb not null check (jsonb_typeof(verification) = 'object' and octet_length(verification::text) <= 16000),
  created_at timestamptz not null default now()
);
create index generated_artifacts_owner_idx on codlumi_private.generated_artifacts(user_id, created_at);
alter table codlumi_private.generated_artifacts enable row level security;
revoke all on codlumi_private.generated_artifacts from public, anon, authenticated, codlumi_execution_submitter, codlumi_execution_worker;
-- No browser policy or runtime role grants yet.
-- Only a future trusted publication service may insert verified artifacts.
-- Verification JSON is evidence supplied by that service, not proof by itself.
commit;
