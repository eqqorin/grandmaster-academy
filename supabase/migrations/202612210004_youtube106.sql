-- The publishing seat is pinned once to the Academy's sole existing administrator.
create schema academy_shorts;
revoke all on schema academy_shorts from public,anon,authenticated;
grant usage on schema academy_shorts to authenticated;
create table academy_shorts.publisher(
 singleton boolean primary key default true check(singleton),
 uid uuid not null references auth.users on delete cascade
);
insert into academy_shorts.publisher(uid) values ((select user_id from academy.dashboard_admins));
create table academy_shorts.posts(
 day date not null, slot int not null check(slot between 1 and 3),
 puzzle text not null, fen text not null, line text[] not null,
 primary key(day,slot), unique(day,puzzle), unique(day,fen)
);
create table academy_shorts.runs(
 day date not null, slot int not null, uid uuid not null references auth.users on delete cascade,
 started timestamptz not null, ply int not null default 0,
 failed boolean not null default false, ms int check(ms between 1 and 30000),
 primary key(day,slot,uid), foreign key(day,slot) references academy_shorts.posts
);
create index shorts_history on academy_shorts.runs(uid,day);
revoke all on all tables in schema academy_shorts from public,anon,authenticated;

create function academy_shorts.play(op text, payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 who uuid := auth.uid();
 d date := (clock_timestamp() at time zone 'America/Los_Angeles')::date;
 manager boolean;
 pos int;
 t timestamptz;
 result jsonb;
 post academy_shorts.posts%rowtype;
 run academy_shorts.runs%rowtype;
begin
 if who is null or not exists (
   select from auth.users u join auth.sessions s on s.user_id=u.id
   join academy.players p on p.id='u:'||u.id::text
   where u.id=who and s.id=(auth.jwt()->>'session_id')::uuid
     and u.email_confirmed_at is not null and u.deleted_at is null
     and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())
 ) then raise exception 'Verified player required'; end if;
 manager := exists(select from academy_shorts.publisher o join academy.dashboard_admins a on a.user_id=o.uid where o.uid=who);
 if op='yesterday' then d:=d-1;
 elsif op in ('post','start','move') then
   if payload->>'day' is distinct from d::text then raise exception 'Day changed'; end if;
   pos:=(payload->>'slot')::int;
   if op='post' then
     if not manager then raise exception 'Owner only'; end if;
     -- A slot can never be overwritten, even by simultaneous requests.
     insert into academy_shorts.posts(day,slot,puzzle,fen,line)
     select d,pos,b.id,b.fen,b.line from academy.rush_bank b
       where b.id=payload->>'id' and cardinality(b.line)%2=1;
     if not found then raise exception 'Unknown puzzle'; end if;
   else
     if manager then raise exception 'Preview only'; end if;
     select * into strict post from academy_shorts.posts p where p.day=d and p.slot=pos;
     if op='start' then
       insert into academy_shorts.runs(day,slot,uid,started)
       values(d,pos,who,clock_timestamp()) on conflict do nothing;
     end if;
     select * into strict run from academy_shorts.runs r
       where r.day=d and r.slot=pos and r.uid=who for update;
     t:=clock_timestamp();
     if op='move' and run.ms is null and not run.failed and t<run.started+interval '30 seconds'
       and (payload->>'ply')::int=run.ply then
       if (payload->>'uci') is distinct from post.line[run.ply+1] then
         run.failed:=true;
       elsif run.ply+1=cardinality(post.line) then
         run.ms:=greatest(1,ceil(extract(epoch from t-run.started)*1000)::int);
         run.ply:=run.ply+1;
       else
         run.ply:=run.ply+2;
       end if;
       update academy_shorts.runs r set failed=run.failed,ms=run.ms,ply=run.ply
       where r.day=d and r.slot=pos and r.uid=who;
     end if;
   end if;
 elsif op is distinct from 'list' then raise exception 'Invalid operation'; end if;
 t:=clock_timestamp();
 with cards as (
   select p.*,r.started,r.ms,r.ply,
     case when manager then 'preview' when r.ms is not null then 'solved'
       when r.failed then 'missed' when op='yesterday' then 'closed'
       when r.started is null then 'ready'
       when t>=r.started+interval '30 seconds' then 'expired' else 'playing' end as state
   from academy_shorts.posts p left join academy_shorts.runs r
     on r.day=p.day and r.slot=p.slot and r.uid=who where p.day=d
 ), scores as (
   select uid,count(*) solved,sum(ms) total from academy_shorts.runs
   where day=d and ms is not null group by uid
 ), ranked as (
   select rank() over(order by solved desc,total) place, p.handle, solved,total,uid=who as mine
   from scores s join academy.players p on p.id='u:'||s.uid::text
 ), leaders as (
   select * from ranked order by place,handle limit 25
 )
 select jsonb_build_object('day',d,'owner',manager,'previous',op='yesterday',
 'cards',coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
   'slot',slot,'state',state,'ms',ms,
   'id',case when manager then puzzle end,
   'fen',case when state<>'ready' then fen end,
   'moves',case when state='playing' then line[1:ply] when state<>'ready' then line end,
   'remaining',case when state='playing' then ceil(extract(epoch from started+interval '30 seconds'-t)*1000) end
 )) order by slot) from cards),'[]'::jsonb),
 'leaders',coalesce((select jsonb_agg(x order by x.place,x.handle) from (
   select * from leaders union all select * from ranked where mine and not exists(select from leaders where mine)
 ) x),'[]'::jsonb)) into result;
 return result;
end $$;
revoke all on function academy_shorts.play(text,jsonb) from public,anon;
grant execute on function academy_shorts.play(text,jsonb) to authenticated;
create function public.youtube106(op text,payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$ select academy_shorts.play(op,payload) $$;
revoke all on function public.youtube106(text,jsonb) from public,anon;
grant execute on function public.youtube106(text,jsonb) to authenticated;
