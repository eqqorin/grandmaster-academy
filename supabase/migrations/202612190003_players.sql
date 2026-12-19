-- Read-only public views of named players and completed matchmaking games.
create index if not exists player_archive_white on academy.games(w,stamp desc,id desc)
 where kind='queue' and result in ('1-0','0-1','1/2-1/2');
create index if not exists player_archive_black on academy.games(b,stamp desc,id desc)
 where kind='queue' and result in ('1-0','0-1','1/2-1/2');

create function public.academy_players(search_name text default '', exact_name text default null,
 page_no integer default 0, game_mode text default 'all') returns jsonb
language plpgsql stable security definer set search_path='' as $players$
declare
 subject academy.players;
 answer jsonb;
 skip_rows bigint:=greatest(0,page_no)::bigint;
begin
 if exact_name is null then
   with matches as (
     select p.handle,p.rating,r.code
     from academy.players p left join academy.player_regions r on p.id='u:'||r.user_id::text
     where p.handle is not null and strpos(lower(p.handle),lower(left(trim(coalesce(search_name,'')),20)))>0
     order by p.rating desc,p.handle limit 13 offset skip_rows*12
   )
   select jsonb_build_object('players',coalesce(jsonb_agg(to_jsonb(m) order by m.rating desc,m.handle),'[]'::jsonb))
   into answer from matches m;
   return answer;
 end if;
 select * into subject from academy.players where lower(handle)=lower(trim(exact_name));
 if not found then return jsonb_build_object('missing',true); end if;
 with games as (
   select g.id,g.stamp,g.seconds,g.inc,g.rated,g.result,g.reason,g.moves,
     g.w=subject.id as white,case when g.w=subject.id then g.b else g.w end as opponent,
     case when g.result='1/2-1/2' then 'D' when (g.w=subject.id)=(g.result='1-0') then 'W' else 'L' end as outcome,
     case when g.rated then case when g.w=subject.id then g.delta else -g.delta end end as change
   from academy.games g
   where g.kind='queue' and g.b is not null and subject.id in (g.w,g.b)
     and g.result in ('1-0','0-1','1/2-1/2')
     and (game_mode='all' or (game_mode='rated' and g.rated) or (game_mode='casual' and not g.rated))
 ), recent as (
   select * from games order by stamp desc,id desc limit 10 offset skip_rows*10
 )
 select jsonb_build_object('handle',subject.handle,'rating',subject.rating,
   'region',(select code from academy.player_regions where 'u:'||user_id::text=subject.id),
   'joined',(subject.created_at at time zone 'UTC')::date,
   'games',count(*),'wins',count(*) filter(where outcome='W'),
   'draws',count(*) filter(where outcome='D'),'losses',count(*) filter(where outcome='L'),
   'mates',count(*) filter(where outcome='W' and reason='Checkmate'),
   'recent',(select coalesce(jsonb_agg(jsonb_build_object(
      'opponent',p.handle,'region',r.code,'white',a.white,'rated',a.rated,'result',a.result,
      'outcome',a.outcome,'reason',a.reason,'date',(a.stamp at time zone 'UTC')::date,
      'seconds',a.seconds,'inc',a.inc,'moves',a.moves,'change',a.change)
      order by a.stamp desc,a.id desc),'[]'::jsonb)
     from recent a left join academy.players p on p.id=a.opponent
       left join academy.player_regions r on a.opponent='u:'||r.user_id::text)
 ) into answer from games;
 return answer;
end $players$;
revoke all on function public.academy_players(text,text,integer,text) from public,anon,authenticated;
grant execute on function public.academy_players(text,text,integer,text) to anon,authenticated;
