begin;
create schema if not exists codlumi_private;
revoke all on schema codlumi_private from public, anon, authenticated;
create table codlumi_private.interview_sessions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 mode text not null check (mode in ('assignment','resume')),
 interview_type text not null check (interview_type in ('technical','hr','mixed')),
 status text not null default 'starting' check (status in ('starting','ready','evaluating','completed','expired','failed')),
 context jsonb not null check (jsonb_typeof(context)='object' and octet_length(context::text)<=100000),
 answers jsonb not null default '[]'::jsonb check (jsonb_typeof(answers)='array' and jsonb_array_length(answers)<=5 and octet_length(answers::text)<=150000),
 question text check (char_length(question) between 1 and 1000),
 operation_id uuid,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default (now()+interval '60 minutes'),
 check (expires_at>created_at),
 check ((status in ('starting','evaluating'))=(operation_id is not null)),
 check (status not in ('ready','evaluating') or (question is not null and jsonb_array_length(answers)<5)),
 check (status<>'completed' or jsonb_array_length(answers)=5),
 check (status not in ('completed','expired','failed') or (context='{}'::jsonb and question is null))
);
create unique index interview_one_active on codlumi_private.interview_sessions(user_id)
 where status in ('starting','ready','evaluating');
create index interview_expiry on codlumi_private.interview_sessions(expires_at);
alter table codlumi_private.interview_sessions enable row level security;
revoke all on codlumi_private.interview_sessions from public, anon, authenticated, service_role;
-- No runtime grants until lifecycle functions and isolation tests are reviewed.
-- Admission must expire stale sessions atomically before inserting a new session.
-- A scheduled cleanup must erase expired context and enforce answer retention.
commit;
