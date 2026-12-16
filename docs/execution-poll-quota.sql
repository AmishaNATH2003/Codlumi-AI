begin;
create table codlumi_private.execution_poll_quota (
 user_id uuid primary key references auth.users(id) on delete cascade,
 window_start timestamptz not null,
 requests integer not null check(requests between 1 and 30)
);
alter table codlumi_private.execution_poll_quota enable row level security;
revoke all on codlumi_private.execution_poll_quota from public,anon,authenticated,codlumi_execution_submitter;
create function codlumi_private.consume_execution_poll(p_user uuid)
returns boolean language sql security definer set search_path = '' as $poll_body$
 with consumed as (
 insert into codlumi_private.execution_poll_quota as q(user_id,window_start,requests)
 values(p_user,statement_timestamp(),1)
 on conflict(user_id) do update set
 window_start=case when q.window_start<=statement_timestamp()-interval '1 minute' then statement_timestamp() else q.window_start end,
 requests=case when q.window_start<=statement_timestamp()-interval '1 minute' then 1 else q.requests+1 end
 where q.window_start<=statement_timestamp()-interval '1 minute' or q.requests<30
 returning user_id
 ) select exists(select 1 from consumed);
$poll_body$;
revoke all on function codlumi_private.consume_execution_poll(uuid) from public,anon,authenticated;
grant execute on function codlumi_private.consume_execution_poll(uuid) to codlumi_execution_submitter;
commit;
