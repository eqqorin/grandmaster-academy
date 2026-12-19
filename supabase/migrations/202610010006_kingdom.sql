-- Private, expiring browser heartbeats. Only the authenticated edge handler supplies actors.
create table academy.presence(device text primary key, who text not null, seen timestamptz not null);
create index presence_seen on academy.presence(seen);
create table academy.laurels(month date, player text references academy.players(id) on delete cascade, place int check(place between 1 and 10), points int, primary key(month,player),unique(month,place));
create table academy.sealed(month date primary key);
alter table academy.presence enable row level security;
alter table academy.laurels enable row level security;
alter table academy.sealed enable row level security;
revoke all on academy.presence,academy.laurels,academy.sealed from public,anon,authenticated;
create index if not exists finished_rated on academy.games(stamp) where rated and result in ('1-0','0-1','1/2-1/2');

-- First three eligible meetings per pair per UTC day. Score once per authoritative game.
create view academy.season_scores with (security_invoker=true) as
with eligible as (
 select *,date_trunc('month',stamp at time zone 'UTC')::date as month,
 row_number() over(partition by least(w,b),greatest(w,b),(stamp at time zone 'UTC')::date order by stamp,id) meeting
 from academy.games where rated and kind='queue' and result in ('1-0','0-1','1/2-1/2')
 and (cardinality(moves)>=12 or reason='Checkmate') and w<>b
), totals as (
 select month,p.id, count(*) played,
 sum(case when result='1/2-1/2' then 1 when (g.w=p.id)=(g.result='1-0') then 3 else 0 end)::int points,
 count(distinct case when g.w=p.id then g.b else g.w end) rivals,max(g.stamp) reached
 from eligible g join academy.players p on p.id in(g.w,g.b)
 where meeting<=3 group by month,p.id
)
select *,row_number() over(partition by month order by points desc,rivals desc,reached,id) place from totals where points>0;
revoke all on academy.season_scores from public,anon,authenticated;

create function public.kingdom_state(actor text,device text,period text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 mo date:=date_trunc('month',now() at time zone 'UTC')::date;
 start_at timestamptz; ranks jsonb; m date;
begin
 if actor is null or actor !~ '^(g:[a-f0-9]{64}|u:[a-f0-9-]{36})$' or device is null or device !~ '^[a-f0-9]{64}$' then raise exception 'Invalid identity';end if;
 if not academy.consume('pulse:'||actor,15,interval '1 minute') then raise exception 'Please wait a minute';end if;
 delete from academy.presence where seen<=now()-interval '90 seconds';
 insert into academy.presence values(device,actor,now()) on conflict on constraint presence_pkey do update set who=excluded.who,seen=excluded.seen;
 if period='pulse' then
 return jsonb_build_object('online',(select count(distinct who) from academy.presence where seen>now()-interval '90 seconds'),
 'members',(select count(distinct who) from academy.presence where left(who,2)='u:' and seen>now()-interval '90 seconds'),
 'profiles',(select count(*) from academy.players),
 'completed',(select count(*) from academy.games where result in ('1-0','0-1','1/2-1/2')),
 'active',(select count(*) from academy.games where result is null and b is not null and stamp + (case when cardinality(moves)%2=0 then white_ms else black_ms end)*interval '1 millisecond'>now()));
 end if;
 if period not in ('all','week','day','season') or period is null then raise exception 'Invalid period';end if;
 for m in select distinct date_trunc('month',stamp at time zone 'UTC')::date from academy.games where rated and result in ('1-0','0-1','1/2-1/2') and stamp < (mo::timestamp at time zone 'UTC') except select month from academy.sealed loop
   insert into academy.sealed values(m) on conflict do nothing;
   if found then
     insert into academy.laurels select month,id,place,points from academy.season_scores where month=m and place<=10;
   end if;
 end loop;
 start_at:=case period when 'day' then date_trunc('day',now(),'UTC') when 'week' then date_trunc('week',now(),'UTC') else '-infinity'::timestamptz end;
 with scores as (
 select p.id,p.handle,p.rating,count(*) played,sum(case when a.result='1/2-1/2' then 0.5 when (a.w=p.id)=(a.result='1-0') then 1 else 0 end) points
 from academy.games a join academy.players p on p.id in(a.w,a.b) where period<>'season' and a.rated and a.result in ('1-0','0-1','1/2-1/2') and a.stamp>=start_at group by p.id
 ), ranked as (
 select *,row_number() over(order by case when period='all' then rating else points end desc,rating desc,handle) place from scores
 union all select p.id,p.handle,p.rating,s.played,s.points,s.place from academy.season_scores s join academy.players p using(id) where period='season' and month=mo
 )
 select coalesce(jsonb_agg(jsonb_build_object('handle',handle,'rating',rating,'points',points,'played',played,'place',place,'mine',id=actor,'medals',(select count(*) from academy.laurels l where l.player=ranked.id)) order by place),'[]') into ranks from ranked where place<=25 or id=actor;
 return jsonb_build_object('leaders',ranks,'awards',(select coalesce(jsonb_agg(jsonb_build_object('month',month,'place',place,'points',points) order by month desc),'[]') from academy.laurels where player=actor));
end $$;
revoke execute on function public.kingdom_state(text,text,text) from public,anon,authenticated;
grant execute on function public.kingdom_state(text,text,text) to service_role;
create policy private_presence on academy.presence for all to anon,authenticated using(false) with check(false);
create policy private_laurels on academy.laurels for all to anon,authenticated using(false) with check(false);
create policy private_sealed on academy.sealed for all to anon,authenticated using(false) with check(false);
