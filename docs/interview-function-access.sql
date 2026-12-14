begin;
create role codlumi_interview_owner nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant usage,create on schema codlumi_private to codlumi_interview_owner;
grant usage on schema public to codlumi_interview_owner;
grant select,insert,update,delete on codlumi_private.interview_sessions to codlumi_interview_owner;
create policy interview_backend_owner on codlumi_private.interview_sessions for all to codlumi_interview_owner using (true) with check (true);
grant select,insert on public.codlumi_verified_activity to codlumi_interview_owner;
create policy interview_owner_read on public.codlumi_verified_activity for select to codlumi_interview_owner using (kind='interview');
create policy interview_owner_insert on public.codlumi_verified_activity for insert to codlumi_interview_owner with check (kind='interview');
do $$
declare sig text;
begin
 foreach sig in array array[
 'admit_interview(uuid,text,text,jsonb)',
 'reserve_interview_answer(uuid,uuid,integer)',
 'ready_interview(uuid,uuid,uuid,text)',
 'record_interview_answer(uuid,uuid,uuid,text,integer,text,text)',
 'fail_interview_operation(uuid,uuid,uuid)',
 'interview_status(uuid,uuid)',
 'cancel_interview(uuid,uuid)',
 'cleanup_interviews()'
 ] loop
 execute 'alter function codlumi_private.'||sig||' security definer';
 execute 'alter function codlumi_private.'||sig||' owner to codlumi_interview_owner';
 execute 'revoke all on function codlumi_private.'||sig||' from public,anon,authenticated,service_role,codlumi_interview_api,codlumi_interview_maintenance';
 if sig='cleanup_interviews()' then
 execute 'grant execute on function codlumi_private.'||sig||' to codlumi_interview_maintenance';
 else
 execute 'grant execute on function codlumi_private.'||sig||' to codlumi_interview_api';
 end if;
 end loop;
end $$;
revoke create on schema codlumi_private from codlumi_interview_owner;
commit;
