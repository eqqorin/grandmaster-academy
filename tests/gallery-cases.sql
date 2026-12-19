-- Run against the isolated pg_temp fixture, never against production tables.
-- Fixture requires temporary users, presence, players, games, academy_progress,
-- a stub uid() driven by test.actor, and the migration mapped to pg_temp.
insert into pg_temp.users(id) values('11111111-1111-1111-1111-111111111111'),('22222222-2222-2222-2222-222222222222');
insert into pg_temp.dashboard_admins values('11111111-1111-1111-1111-111111111111');
insert into pg_temp.players(id,handle) values('a','Alpha'),('b','Bravo');
insert into pg_temp.games(kind,w,b,moves,white_ms,black_ms,seconds,inc,result,stamp) values
 ('friend','a','b','{}',60000,60000,60,0,null,now()),
 ('rematch','a','b','{}',60000,60000,60,0,null,now()),
 ('queue','a',null,'{}',60000,60000,60,0,null,now()),
 ('queue','a','b','{}',60000,60000,60,0,'1-0',now()),
 ('queue','a','b','{}',60000,60000,60,0,null,now()-interval '1 hour'),
 ('queue','a','b','{e2e4}',60000,60000,60,0,null,now()-interval '2 seconds');
do $check$
declare l jsonb; d jsonb; s jsonb; p jsonb;
begin
 l:=pg_temp.academy_watch();
 if l->>'count'<>'1' or l#>>'{games,0,white}'<>'Alpha' or l#>>'{games,0,moves}' is not null then raise exception 'listing %',l; end if;
 d:=pg_temp.academy_watch(l#>>'{games,0,key}')#>'{games,0}';
 if d->>'blackMs'<>'58000' or d->>'whiteMs'<>'60000' or d->'moves'<>'["e2e4"]' or d ?| array['id','w','b','reserved','offer'] then raise exception 'detail %',d;end if;
 if pg_temp.academy_watch('missing')->'games'<>'[]' then raise exception 'unknown';end if;
 if pg_temp.academy_admin_summary() is not null then raise exception 'guest access';end if;
 perform set_config('test.actor','22222222-2222-2222-2222-222222222222',true);
 if pg_temp.academy_admin_summary() is not null then raise exception 'nonadmin';end if;
 perform set_config('test.actor','11111111-1111-1111-1111-111111111111',true);
 s:=pg_temp.academy_admin_summary();
 if s is null or s->>'profiles'<>'2' or s->>'playing'<>'3' or s->>'waiting'<>'1' or s#>>'{results,total}'<>'1' then raise exception 'admin %',s;end if;
 p:=pg_temp.kingdom_state('g:'||repeat('a',64),repeat('a',64),'pulse');
 if p ?| array['profiles','members'] or p->>'active'<>'1' or pg_temp.academy_community_counts() ? 'profiles' then raise exception 'counts %',p;end if;
end $check$;
select 'passed' as gallery_checks,has_function_privilege('anon','pg_temp.academy_admin_summary()','EXECUTE') as guest_admin,has_function_privilege('authenticated','pg_temp.academy_admin_summary()','EXECUTE') as member_check,has_function_privilege('anon','pg_temp.academy_watch(text,int)','EXECUTE') as guest_watch;
rollback;
