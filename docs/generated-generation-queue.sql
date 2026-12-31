begin;
create table codlumi_private.generation_jobs (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 difficulty text not null check(difficulty in ('beginner','intermediate','advanced')),
 status text not null default 'queued' check(status in ('queued','running','completed','failed')),
 created_at timestamptz not null default clock_timestamp(),
 lease_id uuid,
 lease_until timestamptz,
 artifact_id uuid,
 foreign key(artifact_id,user_id) references codlumi_private.generated_artifacts(id,user_id) on delete cascade,
 check ((status='running')=(lease_id is not null and lease_until is not null)),
 check ((lease_id is null)=(lease_until is null)),
 check ((status='completed')=(artifact_id is not null))
);
alter table codlumi_private.generation_jobs enable row level security;
revoke all on codlumi_private.generation_jobs from public,anon,authenticated;
create unique index generation_one_active on codlumi_private.generation_jobs(user_id) where status in ('queued','running');
create index generation_pending on codlumi_private.generation_jobs(created_at,id) where status='queued';
create index generation_owner_history on codlumi_private.generation_jobs(user_id,created_at);
create function codlumi_private.admit_generation(p_user uuid,p_difficulty text)
returns uuid language plpgsql security definer set search_path='' as $body$
declare new_id uuid;
begin
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 if p_user is null or p_difficulty is null or p_difficulty not in ('beginner','intermediate','advanced') then raise exception 'Invalid generation request'; end if;
 perform pg_advisory_xact_lock(193721,2);
 if exists(select 1 from codlumi_private.generation_jobs where user_id=p_user and status in ('queued','running')) then raise exception 'Active generation exists'; end if;
 if (select count(*) from codlumi_private.generation_jobs where user_id=p_user and created_at>clock_timestamp()-interval '24 hours')>=3 then raise exception 'Generation limit reached'; end if;
 if (select count(*) from codlumi_private.generation_jobs where created_at>clock_timestamp()-interval '24 hours')>=30 then raise exception 'Global generation limit reached'; end if;
 if (select count(*) from codlumi_private.generation_jobs where status in ('queued','running'))>=5 then raise exception 'Generation queue full'; end if;
 insert into codlumi_private.generation_jobs(user_id,difficulty) values(p_user,p_difficulty) returning id into new_id;
 return new_id;
end;
$body$;
create function codlumi_private.generation_status(p_user uuid,p_job uuid)
returns jsonb language sql stable security definer set search_path='' as $body$
 select jsonb_build_object('id',id,'status',status,'difficulty',difficulty,'artifactId',artifact_id,'createdAt',created_at)
 from codlumi_private.generation_jobs where user_id=p_user and id=p_job
$body$;
revoke all on function codlumi_private.admit_generation(uuid,text) from public,anon,authenticated;
revoke all on function codlumi_private.generation_status(uuid,uuid) from public,anon,authenticated;
-- No runtime grants until worker lifecycle and publication atomicity are tested.
commit;
