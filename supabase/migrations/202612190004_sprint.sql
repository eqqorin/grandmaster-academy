-- Ranked daily campaign. Seed separately with private output of tools/generate-sprint.mjs.
create table academy.sprint_bank(
 id bigint generated always as identity primary key, fen text not null unique,
 answer text not null check(answer ~ '^[a-h][1-8][a-h][1-8]$')
);
create table academy.sprint_decks(
 event_day date primary key, puzzles bigint[] not null check(cardinality(puzzles)=5)
);
create table academy.sprint_attempts(
 player text references academy.players(id) on delete cascade,
 event_day date references academy.sprint_decks(event_day),
 slot integer check(slot between 1 and 5),
 started timestamptz not null,
 elapsed integer check(elapsed between 0 and 30000),
 status text not null check(status in ('open','solved','miss','expired','review')),
 primary key(player,event_day,slot),
 check((status='open')=(elapsed is null))
);
create index sprint_scoring on academy.sprint_attempts(event_day,player) where status='solved';
alter table academy.sprint_bank enable row level security;
alter table academy.sprint_decks enable row level security;
alter table academy.sprint_attempts enable row level security;
revoke all on academy.sprint_bank,academy.sprint_decks,academy.sprint_attempts from public,anon,authenticated;

create function public.sprint_play(event_date date, puzzle_no integer, played text default null)
returns jsonb language plpgsql security definer set search_path='' as $play$
declare
 me text:='u:'||auth.uid()::text;
 now_at timestamptz:=clock_timestamp();
 a academy.sprint_attempts;
 problem academy.sprint_bank;
 ms integer;
begin
 if event_date is distinct from (now_at at time zone 'UTC')::date or
    puzzle_no is null or puzzle_no not between 1 and 5 then raise exception 'Refresh the daily event'; end if;
 if not exists(select 1 from academy.players p join auth.users u on p.id='u:'||u.id::text
   where p.id=me and u.email_confirmed_at is not null and p.handle is not null for update of p)
 then raise exception 'Verified player required'; end if;
 if played is null then
   if not exists(select 1 from academy.sprint_decks where event_day=event_date) then
     insert into academy.sprint_decks(event_day,puzzles)
     select event_date,array(
       select b.id from academy.sprint_bank b
       left join (select puzzle,max(event_day) last_used from academy.sprint_decks
         cross join lateral unnest(puzzles) as list(puzzle) group by puzzle) recent on recent.puzzle=b.id
       order by recent.last_used nulls first,random() limit 5)
     on conflict do nothing;
   end if;
   update academy.sprint_attempts set status='expired',elapsed=30000
    where player=me and event_day=event_date and status='open'
      and started<=clock_timestamp()-interval '30 seconds';
   if puzzle_no>1 and not exists(select 1 from academy.sprint_attempts where player=me
     and event_day=event_date and slot=puzzle_no-1 and status<>'open')
   then raise exception 'Complete the previous puzzle';end if;
   insert into academy.sprint_attempts(player,event_day,slot,started,status)
   values(me,event_date,puzzle_no,clock_timestamp(),'open') on conflict do nothing;
 end if;
 select * into a from academy.sprint_attempts where player=me and event_day=event_date and slot=puzzle_no for update;
 if not found then raise exception 'Start a puzzle first';end if;
 select b.* into strict problem from academy.sprint_bank b join academy.sprint_decks d
   on d.puzzles[puzzle_no]=b.id where d.event_day=event_date;
 now_at:=clock_timestamp();
 if (now_at at time zone 'UTC')::date<>event_date then raise exception 'Refresh the daily event';end if;
 ms:=least(30000,greatest(0,floor(extract(epoch from now_at-a.started)*1000)))::int;
 if a.status='open' and (played is not null or ms>=30000) then
   update academy.sprint_attempts set elapsed=ms,status=case
     when ms>=30000 then 'expired'
     when played is distinct from problem.answer then 'miss'
     when ms<500 then 'review' else 'solved' end
   where player=me and event_day=event_date and slot=puzzle_no returning * into a;
 end if;
 return jsonb_build_object('slot',a.slot,'status',a.status,'elapsed',a.elapsed,
   'remaining',case when a.status='open' then 30000-ms else 0 end,
   'fen',case when a.status='open' then problem.fen end);
end $play$;
revoke all on function public.sprint_play(date,integer,text) from public,anon,authenticated;
grant execute on function public.sprint_play(date,integer,text) to authenticated;

-- Only public names, optional flags and competitive results leave the private schema.
create function public.sprint_board(span text default 'day', lookup_name text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $board$
declare
 today date:=(now() at time zone 'UTC')::date;
 since_day date;
 me text:='u:'||auth.uid()::text;
 output jsonb;
begin
 since_day:=case span when 'day' then today when 'week' then date_trunc('week',today::timestamp)::date
   when 'all' then '-infinity'::date else null end;
 if since_day is null then raise exception 'Unknown period';end if;
 with daily as (
   select event_day,player,count(*) solves,sum(elapsed) total
   from academy.sprint_attempts where status='solved' and event_day<=today group by event_day,player
 ), finishes as (
   select player,rank() over(partition by event_day order by solves desc,total) as place
   from daily where event_day<today and solves>=3
 ), medals as (
   select player,min(place) as medal from finishes where place<=3 group by player
 ), scores as (
   select player,sum(solves) solves,sum(total) total
   from daily where event_day>=since_day group by player
 ), ranks as (
   select player,solves,round(total/solves) as average,
    rank() over(order by solves desc,total) as place,count(*) over() as entrants
   from scores
 ), rows_out as (
   select p.handle,region.code,coalesce(r.player=me,false) mine,r.place,r.solves,r.average,m.medal,
     round(100.0*(r.entrants-r.place+1)/r.entrants,1) percentile
   from ranks r join academy.players p on p.id=r.player left join medals m on m.player=r.player
   left join academy.player_regions region on 'u:'||region.user_id::text=r.player
 ), chosen as (
   select id from academy.players where lower(handle)=lower(lookup_name)
 )
 select jsonb_build_object(
   'day',today,'ready',(select count(*)>=5 from academy.sprint_bank),
   'account',auth.uid() is not null,
   'named',exists(select 1 from academy.players where id=me and handle is not null),
   'entrants',(select count(*) from scores),
   'leaders',(select coalesce(jsonb_agg(to_jsonb(x) order by place,handle),'[]') from
      (select * from rows_out order by place,handle limit 50) x),
   'mine',(select to_jsonb(x) from rows_out x where mine),
   'medal',(select medal from medals where player=me),
   'profile',(select to_jsonb(x) from rows_out x where lower(handle)=lower(lookup_name)),
   'profileMedal',(select medal from medals where player=(select id from chosen)),
   'attempts',(select coalesce(jsonb_agg(jsonb_build_object('slot',slot,'status',
      case when status='open' and started<=now()-interval '30 seconds' then 'expired' else status end,
      'elapsed',elapsed) order by slot),'[]') from academy.sprint_attempts where player=me and event_day=today)
 ) into output;
 return output;
end $board$;
revoke all on function public.sprint_board(text,text) from public,anon,authenticated;
grant execute on function public.sprint_board(text,text) to anon,authenticated;

-- Read-only owner review. A fast solve is not proof of cheating.
create function public.sprint_flags() returns jsonb
language plpgsql stable security definer set search_path='' as $flags$
begin
 if not exists(select 1 from academy.dashboard_admins a join auth.users u on u.id=a.user_id
    where a.user_id=auth.uid() and u.email_confirmed_at is not null) then return null;end if;
 return (select coalesce(jsonb_agg(to_jsonb(f) order by f.event_day desc,f.elapsed),'[]'::jsonb)
   from (select p.handle,a.event_day,a.slot,a.elapsed
     from academy.sprint_attempts a join academy.players p on p.id=a.player
     where a.status='review' order by a.started desc limit 25) f);
end $flags$;
revoke all on function public.sprint_flags() from public,anon,authenticated;
grant execute on function public.sprint_flags() to authenticated;
