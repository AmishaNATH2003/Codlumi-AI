begin;
create table public.codlumi_verified_activity (
  proof_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('assessment','interview')),
  subject_id text not null,
  score integer not null check (score between 0 and 100),
  completed_at timestamptz not null default now()
);
create index codlumi_activity_user_date on public.codlumi_verified_activity(user_id, completed_at);
alter table public.codlumi_verified_activity enable row level security;
revoke all on public.codlumi_verified_activity from public, anon, authenticated, service_role;
grant select on public.codlumi_verified_activity to authenticated;
grant select, insert on public.codlumi_verified_activity to service_role;
create policy "Read own verified activity" on public.codlumi_verified_activity for select to authenticated using ((select auth.uid()) = user_id);
commit;
