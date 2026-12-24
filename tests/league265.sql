-- Inside tests/learning244.sql only, after campaigns and the adult fixture.
\ir ../database/league265.sql
insert into auth.users(id,email_confirmed_at)
 select md5(n::text)::uuid,now() from generate_series(201,212)n on conflict do nothing;
insert into auth.sessions(id,user_id)
 select md5(n::text)::uuid,md5(n::text)::uuid from generate_series(201,212)n on conflict do nothing;
insert into academy.players(id,handle)
 select 'u:'||md5(n::text)::uuid,'Student'||n from generate_series(201,212)n on conflict do nothing;
insert into gma_next.adults265(pupil,state,expires)
 select md5(n::text)::uuid,'approved',now()+interval '1 day' from generate_series(202,212)n
 on conflict(pupil) do update set state='approved',expires=excluded.expires;
set local role authenticated;
do $$
declare p jsonb:=jsonb_build_object('owner',md5('201')::uuid); r jsonb;
begin
 perform login244(201,'aal1');
 assert not has_function_privilege('anon','public.academy_league265(text,jsonb)','execute');
 assert not has_schema_privilege('authenticated','gma_next','usage');
 r:=public.academy_league265('read',p);
 assert r @> '{"eligible":false,"joined":false}'::jsonb and not r?'fen';
 p:=p||jsonb_build_object('week',r->>'week','share',true);
 r:=public.academy_league265('join',p);
 assert r @> '{"joined":true,"sharing":false}'::jsonb and r?'fen' and not r?'answer';
 begin
  perform public.academy_league265('play',p||'{"step":2,"move":"a2a3"}');
  assert false,'step was skipped';
 exception when raise_exception then assert sqlerrm='Refresh the board';end;
 begin
  perform public.academy_league265('read',p||jsonb_build_object('owner',md5('202')::uuid));
  assert false,'wrong owner accepted';
 exception when raise_exception then assert sqlerrm='Sign in again';end;
end $$;
reset role;
do $$
declare
 wk date:=date_trunc('week',statement_timestamp() at time zone 'UTC')::date;
 r jsonb;p jsonb;m text; n int; i int; first_board text;
begin
 assert (select count(*) from gma_next.league_pool265)=7136;
 select fen into first_board from gma_next.league_pool265 where served=wk and slot=1;
 for n in 201..212 loop
  perform login244(n,'aal1');
  p:=jsonb_build_object('owner',md5(n::text)::uuid,'week',wk,'share',n between 202 and 211);
  r:=public.academy_league265('join',p);
  assert r->>'fen'=first_board;
  for i in 1..5 loop
   select answer into strict m from gma_next.league_pool265 where served=wk and slot=i;
   if n=211 and i=1 then m:='a1a1';end if;
   r:=public.academy_league265('play',p||jsonb_build_object('step',i,'move',m,'score',1000));
   assert (r->>'attempts')::int=i and not r?'answer';
   if i<5 then assert r?'fen' and not r?'leaders';end if;
  end loop;
  assert not r?'fen';
  if n in (201,212) then
   assert not r?'leaders' and not r?'alias' and (r->>'score')::int=5;
   r:=public.academy_league265('join',p||'{"share":true}');
   assert r @> '{"sharing":false,"attempts":5}'::jsonb;
  elsif n<211 then
   assert r->'leaders'='[]'::jsonb and r->>'rank' is null;
  else
   assert jsonb_array_length(r->'leaders')=10 and (r->>'rank')::int=10;
   assert r#>>'{leaders,8,rank}'='1' and r#>>'{leaders,9,score}'='4';
   assert (r->'leaders')::text not like '%Student%' and (r->'leaders')::text not like '%pupil%';
  end if;
 end loop;
 perform login244(202);
 p:=jsonb_build_object('owner',md5('202')::uuid,'week',wk,'share',true);
 r:=public.academy_league265('withdraw',p);
 assert not r?'leaders';
 r:=public.academy_league265('join',p);
 assert r @> '{"sharing":false,"score":5,"attempts":5}'::jsonb;
 perform login244(203);
 p:=p||jsonb_build_object('owner',md5('203')::uuid);
 assert public.academy_league265('read',p)->'leaders'='[]'::jsonb;
 insert into academy.games(id,w,b,stamp,seconds) values(gen_random_uuid(),'u:'||md5('203')::uuid,'u:'||md5('204')::uuid,now(),86400);
 assert public.academy_league265('read',p) ? 'leaders';
 insert into academy.games(id,w,b,stamp) values(gen_random_uuid(),'u:'||md5('203')::uuid,'u:'||md5('204')::uuid,now());
 r:=public.academy_league265('read',p);
 assert r @> '{"live":true}'::jsonb and not r?'fen' and not r?'leaders';
end $$;
