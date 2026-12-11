-- Run in the Supabase SQL editor on a test project first.
begin;
create schema if not exists codlumi_private;
revoke all on schema codlumi_private from public, anon, authenticated;
create table if not exists codlumi_private.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  bucket timestamptz not null,
  calls integer not null check (calls between 1 and 10),
  primary key (user_id, bucket)
);
alter table codlumi_private.ai_usage enable row level security;
revoke all on codlumi_private.ai_usage from public, anon, authenticated;
grant usage on schema codlumi_private to service_role;
grant select, insert, update on codlumi_private.ai_usage to service_role;
create or replace function public.codlumi_consume_ai_quota(p_user_id uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare accepted integer;
begin
  insert into codlumi_private.ai_usage as usage (user_id, bucket, calls)
  values (p_user_id, date_trunc('minute', now()), 1)
  on conflict (user_id, bucket) do update set calls = usage.calls + 1
  where usage.calls < 10
  returning calls into accepted;
  return accepted is not null;
end;
$$;
revoke all on function public.codlumi_consume_ai_quota(uuid) from public, anon, authenticated;
grant execute on function public.codlumi_consume_ai_quota(uuid) to service_role;
commit;
