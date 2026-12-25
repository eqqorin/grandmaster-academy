begin;
set local role authenticated;
do $$
declare i int; a text; n int; elevated boolean; u uuid; r record;
begin
 foreach i in array array[1,1001,1000] loop
 foreach a in array array['aal1','aal2'] loop
  u:=ident(i);
  elevated:=i=1000 and a='aal2';
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'session_id',u,'aal',a)::text,true);
  assert (select count(*) from gm.game_moves)=case when elevated then 60000 when i=1001 then 0 else 60 end;
  assert (select count(*) from public.coach_signal255)=case when a='aal2' and i<=1000 then 1 else 0 end;
  assert (select count(*) from gma_access.tasks)=case when elevated then 5000 when i=1001 then 0 else 5 end;
  assert (select count(*) from public.academy_progress)=case when elevated then 1000 when i=1001 then 0 else 1 end;
  for r in select schemaname s,tablename t from pg_policies where policyname='record_visibility' loop
   execute format('delete from %I.%I where false',r.s,r.t);
   begin
    execute format('insert into %I.%I default values returning 1',r.s,r.t) into n;
    assert elevated and n=1;
   exception when insufficient_privilege then assert not elevated;
   end;
  end loop;
  update gm.profiles set handle='test' where user_id=ident(2) returning 1 into n;
  assert found=elevated;
  begin
   insert into gm.profiles(user_id,handle) values(ident(2),'test') on conflict(user_id) do update set handle='updated' returning 1 into n;
   assert elevated and n=1;
  exception when insufficient_privilege then assert not elevated;
  end;
  delete from gm.profiles where user_id=ident(3) returning 1 into n;
  assert found=elevated;
 end loop;
 end loop;
end $$;
reset role;
update auth.sessions set not_after=now()-interval '1 hour' where id=ident(1000);
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',ident(1000),'session_id',ident(1000),'aal','aal2')::text,true);
do $$ begin assert not exists(select from public.academy_progress); end $$;
rollback;
