-- Apply after execution-queue.sql in a disposable database first.
begin;
create role codlumi_execution_submitter nologin;
grant usage on schema codlumi_private to codlumi_execution_submitter;
create function codlumi_private.admit_execution(p_user uuid,p_files jsonb)
returns uuid language plpgsql security definer set search_path = '' as $admission$
declare new_id uuid;
begin
 if p_user is null or p_files is null or jsonb_typeof(p_files) <> 'object'
 or octet_length(p_files::text)>100000 then raise exception 'Invalid submission'; end if;
 if not (p_files ? 'UserService.java' and p_files ? 'UserController.java') then raise exception 'Invalid submission'; end if;
 if exists(select 1 from jsonb_each(p_files) f where f.key not in ('UserService.java','UserController.java','UserServiceTest.java') or jsonb_typeof(f.value)<>'string' or length(f.value #>> '{}')>12000) then raise exception 'Invalid submission'; end if;
 -- Serialize admissions, including capacity and per-user checks.
 perform pg_advisory_xact_lock(193721,1);
 if exists(select 1 from codlumi_private.execution_jobs where user_id=p_user and status in ('queued','running')) then raise exception 'Active execution exists'; end if;
 if (select count(*) from codlumi_private.execution_jobs where user_id=p_user and created_at>now()-interval '1 minute')>=3 then raise exception 'Submission limit reached'; end if;
 if (select count(*) from codlumi_private.execution_jobs where status in ('queued','running'))>=20 then raise exception 'Queue capacity reached'; end if;
 insert into codlumi_private.execution_jobs(user_id,assessment_id,files) values(p_user,1,p_files) returning id into new_id;
 return new_id;
end;
$admission$;
revoke all on function codlumi_private.admit_execution(uuid,jsonb) from public,anon,authenticated;
grant execute on function codlumi_private.admit_execution(uuid,jsonb) to codlumi_execution_submitter;
-- Trusted backend only: derives p_user from verified authentication.
-- Do not grant this role to browser-facing roles.
commit;
