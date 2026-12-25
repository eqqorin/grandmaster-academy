begin;
set local lock_timeout='2s';
set local statement_timeout='10s';
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); sid uuid:=gen_random_uuid();
 k text:=repeat('1',64); lessons text[]:=array_fill('Drill'::text,array[7]); r jsonb;
begin
 insert into auth.users(id,email_confirmed_at,is_anonymous) values(a,now(),false),(b,now(),false);
 insert into auth.sessions(id,user_id,not_after) values(sid,a,now()+interval '2 minutes');
 insert into public.review_plans289(owner,plan_id,title,tasks) values(b,k,'Other',lessons);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'session_id',sid,'role','authenticated')::text,true);
 if has_table_privilege('anon','public.review_plans289','select') or has_function_privilege('anon','public.academy_plan289(uuid,text,text,text[],integer,boolean,integer)','execute') then raise exception 'anonymous grant'; end if;
 set local role authenticated;
 if has_table_privilege(current_user,'public.review_plans289','insert,update,delete') then raise exception 'direct write'; end if;
 begin
  perform public.academy_plan289(b,k,'Foreign',lessons,1,true,0);
  raise exception 'cross owner';
 exception when insufficient_privilege then null; end;
 begin
  perform public.academy_plan289(a,k,'Invalid',lessons,8,true,0);
  raise exception 'invalid day';
 exception when invalid_parameter_value then null; end;
 perform public.academy_plan289(a,k,'Game',lessons,0,false,0);
 perform public.academy_plan289(a,k,'Game',lessons,1,true,0);
 perform public.academy_plan289(a,k,'Game',lessons,7,true,0);
 perform public.academy_plan289(a,k,'Game',lessons,1,false,1);
 r:=public.academy_plan289(a,k,'Stale retry',lessons,1,true,0);
 if r->>'title'<>'Game' or r->'done'<>'[false,false,false,false,false,false,true]'::jsonb or r->>'revision'<>'4' then raise exception 'merge or retry'; end if;
 if (select count(*) from public.review_plans289)<>1 or exists(select from public.review_plans289 where owner=b) then raise exception 'isolation'; end if;
 lessons[2]:='Adaptive exercise';
 r:=public.academy_plan289(a,k,'Game',lessons,2,true,0);
 if r->>'started_at' is null or r->'finished'->>1 is distinct from 'Adaptive exercise' or r->'tasks'->>1 is distinct from 'Drill' then raise exception 'snapshot'; end if;
 lessons[2]:='Later suggestion';
 r:=public.academy_plan289(a,k,'Game',lessons,2,true,0);
 if r->'finished'->>1 is distinct from 'Adaptive exercise' then raise exception 'stale rewrite'; end if;
 r:=public.academy_plan289(a,k,'Game',lessons,2,false,1);
 if r->'finished'->>1 is not null or (r->>'started_at')::timestamptz<>now() then raise exception 'undo'; end if;
 reset role;
 update auth.sessions set not_after=now()-interval '1 minute' where id=sid;
 set local role authenticated;
 if exists(select from public.review_plans289) then raise exception 'expired session'; end if;
 reset role;
end $test$;
select 'passed' as review_plan_checks;
rollback;