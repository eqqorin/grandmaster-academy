-- Production smoke test, isolated claims and synthetic rows. Always roll back.
begin;
set local lock_timeout='2s';
set local statement_timeout='10s';
do $test$
declare
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); sid uuid:=gen_random_uuid();
  claims jsonb:=jsonb_build_object('sub',a,'session_id',sid,'role','authenticated','aal','aal1');
  ok jsonb; ct int; bucket text;
begin
  insert into auth.users(id,email_confirmed_at,is_anonymous) values (a,now(),false),(b,now(),false);
  insert into auth.sessions(id,user_id,not_after) values (sid,a,now()+interval '1 minute');
  insert into gma_access.roles(person,kind,approved) values(a,'student',true) on conflict do nothing;
  insert into public.academy_progress(owner,revision,payload,modified) values (a,1,'{}',now()),(b,1,'{}',now());
  insert into public.coach_signal255(coach,revision) values(a,gen_random_uuid()),(b,gen_random_uuid());
  perform set_config('request.jwt.claims','{}',true);
  set local role anon;
  begin
    perform 1 from public.academy_progress where owner=a;
    raise exception 'unexpected anonymous grant';
  exception when insufficient_privilege then null; end;
  if has_function_privilege(current_user,'public.academy_vitals282(text,jsonb)','execute') then raise exception 'anonymous vitals access'; end if;
  reset role;
  perform set_config('request.jwt.claims',claims::text,true);
  set local role authenticated;
  if has_table_privilege(current_user,'academy_shorts.posts','select,insert,update,delete')
     or has_table_privilege(current_user,'academy_shorts.publisher','select,insert,update,delete')
     or has_table_privilege(current_user,'academy_shorts.runs','select,insert,update,delete')
     then raise exception 'publishing privilege'; end if;
  if exists(select 1 from public.academy_files247('student-uploads','') where not mine) then raise exception 'unlinked files'; end if;
  if public.academy_vitals282('sample','{"layout":"wide","build":286,"values":{"lcp":1000}}') is distinct from 'true'::jsonb then raise exception 'current metrics'; end if;
  if public.academy_vitals282('sample','{"layout":"wide","build":0,"values":{"lcp":1000}}') is distinct from 'false'::jsonb then raise exception 'invalid build'; end if;
  if auth.uid() is distinct from a then raise exception 'fixture context'; end if;
  if (select count(*) from public.academy_progress where owner=a)<>1 then raise exception 'own progress'; end if;
  if exists(select 1 from public.academy_progress where owner=b) then raise exception 'other progress'; end if;
  update public.academy_progress set revision=2 where owner=b;
  get diagnostics ct=row_count;
  if ct<>0 then raise exception 'other write'; end if;
  if exists(select from public.coach_signal255 where coach in (a,b)) then raise exception 'coach AAL1'; end if;
  foreach bucket in array array['lessons','puzzles'] loop
    if not gma_files.allowed(bucket,'published/fixture.pdf','read')
      or gma_files.allowed(bucket,'drafts/fixture.pdf','read')
      or gma_files.allowed(bucket,'published/fixture.pdf','add')
      or gma_files.allowed(bucket,'published/fixture.pdf','remove')
      then raise exception 'curriculum permission mismatch'; end if;
  end loop;
  if not gma_files.allowed('student-uploads',a::text||'/private/fixture.pdf','add')
     or gma_files.allowed('student-uploads',b::text||'/private/fixture.pdf','read')
     or gma_files.allowed('coach-materials',b::text||'/private/fixture.pdf','read')
     or gma_files.allowed('coach-materials',a::text||'/private/fixture.pdf','add')
     then raise exception 'private file policy mismatch'; end if;
  if has_table_privilege(current_user,'academy.vitals282','select,insert,update,delete') then raise exception 'direct metrics privilege'; end if;
  select public.academy_vitals282('sample','{"layout":"phone","build":282,"values":{"lcp":2261,"cls":8,"inp":110,"ttfb":135}}') into ok;
  if ok is distinct from 'true'::jsonb then raise exception 'valid metrics'; end if;
  if public.academy_vitals282('sample','{"layout":"phone","build":282,"values":{"lcp":2200},"url":"no"}') is distinct from 'false'::jsonb then raise exception 'unexpected fields'; end if;
  if public.academy_vitals282('sample','{"layout":"wide","build":282,"values":{"inp":60001}}') is distinct from 'false'::jsonb then raise exception 'invalid range'; end if;
  begin
    perform public.academy_vitals282('report','{"days":28}');
    raise exception 'unexpected report AAL1';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',(claims||'{"aal":"aal2"}')::text,true);
  if (select count(*) from public.coach_signal255 where coach=a)<>1 or exists(select from public.coach_signal255 where coach=b) then raise exception 'coach isolation'; end if;
  begin
    perform public.academy_vitals282('report','{"days":28}');
    raise exception 'unexpected non-admin report';
  exception when insufficient_privilege then null; end;
  reset role;
  update auth.sessions set not_after=now()-interval '1 minute' where id=sid;
  set local role authenticated;
  if exists(select from public.academy_progress where owner=a) then raise exception 'expired session'; end if;
  begin
    perform public.academy_vitals282('sample','{}');
    raise exception 'expired sample';
  exception when insufficient_privilege then null; end;
  reset role;
end $test$;
select 'pass' as permission_checks;
rollback;