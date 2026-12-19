-- One immutable pledge per player per UTC week.
create table academy.banners(
 week date not null, player text references academy.players(id) on delete cascade,
 house text not null check(house in ('dawn','frost','veil')),
 pledged timestamptz not null default now(), primary key(week,player)
);
alter table academy.banners enable row level security;
revoke all on academy.banners from public,anon,authenticated;
create policy banners_private on academy.banners for all to anon,authenticated using(false) with check(false);

create function public.realm_report(actor text, pledge text, lookup_name text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 monday date:=date_trunc('week',now() at time zone 'UTC')::date;
 me academy.players; subject academy.players; badge text;
 wars jsonb; rivals jsonb; career jsonb;
begin
 if actor is null or actor !~ '^(g:[a-f0-9]{64}|u:[a-f0-9-]{36})$' then raise exception 'Invalid identity';end if;
 if not academy.consume('realm:'||actor,20,interval '1 minute') then raise exception 'Please wait a minute';end if;
 select * into me from academy.players where id=actor;
 if pledge is not null then
   if me.id is null then raise exception 'Player required';end if;
   insert into academy.banners(week,player,house) values(monday,actor,pledge) on conflict do nothing;
 end if;
 select house into badge from academy.banners where week=monday and player=actor;
 with matches as (
   select g.*,wb.week,wb.house wh,bb.house bh,
     case when seconds<180 then 'pass' when seconds<600 then 'keep' else 'citadel' end zone,
     row_number() over(partition by least(w,b),greatest(w,b),(stamp at time zone 'UTC')::date order by stamp,g.id) meeting
   from academy.games g
   join academy.banners wb on wb.player=g.w and wb.week=date_trunc('week',g.stamp at time zone 'UTC')::date
   join academy.banners bb on bb.player=g.b and bb.week=wb.week
   where g.rated and g.kind='queue' and g.result in ('1-0','0-1','1/2-1/2')
   and wb.week in (monday,monday-7) and wb.house<>bb.house
   and greatest(wb.pledged,bb.pledged)<=g.stamp
   and (cardinality(g.moves)>=12 or g.reason='Checkmate')
 ), earned as (
   select week,zone,v.house,v.player,case when result='1/2-1/2' then 1 when result=v.victory then 3 else 0 end pts
   from matches cross join lateral (values(wh,w,'1-0'),(bh,b,'0-1')) v(house,player,victory) where meeting<=3
 ), totals as (
   select week,zone,house,sum(pts) points,coalesce(sum(pts) filter(where player=actor),0) mine from earned group by week,zone,house
 )
 select coalesce(jsonb_agg(to_jsonb(totals)),'[]') into wars from totals;
 -- Only the caller sees their personal head-to-head history.
 with games as (
   select p.handle,g.stamp,g.id,case when result='1/2-1/2' then 'D' when (actor=w)=(result='1-0') then 'W' else 'L' end outcome
   from academy.games g join academy.players p on p.id=case when actor=w then b else w end
   where me.id is not null and actor in(w,b) and result in ('1-0','0-1','1/2-1/2')
 ), records as (
   select handle,count(*) played,count(*) filter(where outcome='W') wins,count(*) filter(where outcome='D') draws,
    count(*) filter(where outcome='L') losses,(array_agg(outcome order by stamp desc,id desc))[1:5] recent
   from games group by handle order by count(*) desc,max(stamp) desc limit 25
 )
 select coalesce(jsonb_agg(to_jsonb(records)),'[]') into rivals from records;
 if lookup_name is null then subject:=me;
 else select * into subject from academy.players where lower(handle)=lower(lookup_name); end if;
 if subject.id is not null then
   with games as (
    select stamp,seconds,reason,cardinality(moves) plies,
     case when result='1/2-1/2' then 'D' when (subject.id=w)=(result='1-0') then 'W' else 'L' end outcome
    from academy.games where subject.id in(w,b) and rated and result in ('1-0','0-1','1/2-1/2')
   )
   select jsonb_build_object('handle',subject.handle,'rating',subject.rating,'mine',subject.id=actor,
    'joined',(subject.created_at at time zone 'UTC')::date,'games',count(*),'wins',count(*) filter(where outcome='W'),
    'draws',count(*) filter(where outcome='D'),'mates',count(*) filter(where outcome='W' and reason='Checkmate'),
    'longGames',count(*) filter(where plies>=80),'fast',count(*) filter(where seconds<600),
    'first',(min(stamp) at time zone 'UTC')::date,'firstWin',((min(stamp) filter(where outcome='W')) at time zone 'UTC')::date,
    'last',(max(stamp) at time zone 'UTC')::date,
    'medals',(select coalesce(jsonb_agg(jsonb_build_object('month',month,'place',place) order by month desc),'[]') from academy.laurels where player=subject.id)
   ) into career from games;
 end if;
 return jsonb_build_object('week',monday,'previous',monday-7,'house',badge,'handle',me.handle,
   'wars',wars,'rivals',rivals,'career',career);
end $$;
revoke execute on function public.realm_report(text,text,text) from public,anon,authenticated;
grant execute on function public.realm_report(text,text,text) to service_role;
