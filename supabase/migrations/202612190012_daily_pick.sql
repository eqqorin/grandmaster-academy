-- A community poll, independent of chess Elo, ranked puzzles and XP.
-- Freeze the ordered set for stable daily links. Never accept a client position.
create table academy.pick_calendar(
 slot integer primary key check(slot between 0 and 344),
 puzzle text not null unique, fen text not null
);
insert into academy.pick_calendar(slot,puzzle,fen)
 select row_number() over (order by id collate "C")-1,id,fen from academy.rush_bank
 where cardinality(line)=3 and rating<=1450;
do $$
begin
 if (select count(*) from academy.pick_calendar)<>345 or
 (select md5(string_agg(id||':'||fen||':'||line[1],'|' order by id collate "C"))
 from academy.rush_bank where cardinality(line)=3 and rating<=1450)
 is distinct from '8879cda1e1cf62f10558f4c272a8383a'
 then raise exception 'Daily position catalog mismatch';end if;
end $$;
create table academy.pick_choices(
 played_on date not null, voter uuid not null references auth.users(id) on delete cascade,
 choice text not null check(choice ~ '^[a-h][1-8][a-h][1-8][qrbn]?$'),
 primary key(played_on,voter)
);
create index pick_by_voter on academy.pick_choices(voter,played_on);
alter table academy.pick_calendar enable row level security;
alter table academy.pick_choices enable row level security;
revoke all on academy.pick_calendar, academy.pick_choices from public,anon,authenticated;

-- Only the existing game server can record a ballot, after verifying a legal move
-- with chess.js against the exact position returned here. Lock by day and account.
create function public.academy_pick(actor text, task text, target date, puzzle_id text, uci text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 utc_day date:=(clock_timestamp() at time zone 'UTC')::date;
 p academy.pick_calendar;
 uid uuid;
 counts jsonb:='[]'; n int; own text;
begin
 if actor is null or actor !~ '^(u:[0-9a-f-]{36}|g:[0-9a-f]{64})$' then raise exception 'Access denied';end if;
 if left(actor,2)='u:' then
   uid:=substring(actor from 3)::uuid;
   if not exists(select from auth.users where id=uid and email_confirmed_at is not null) then raise exception 'Access denied';end if;
 end if;
 if task='insights' then
   if uid is null or not exists(select from academy.dashboard_admins where user_id=uid) then raise exception 'Access denied';end if;
   -- Seven fully elapsed UTC days, and the same cohort's activity one week earlier.
   return (with recent as (
     select voter,count(*) days from academy.pick_choices
     where played_on between utc_day-7 and utc_day-1 group by voter
   ) select jsonb_build_object('participants',count(*),'ballots',coalesce(sum(days),0),
    'repeat',count(*) filter(where days>=2),
    'returning',count(*) filter(where exists(select from academy.pick_choices x
     where x.voter=r.voter and x.played_on between utc_day-14 and utc_day-8)))
   from recent r);
 end if;
 if task is null or task not in ('position','record','results') or target is null or target>utc_day
   or target<utc_day-30 or (task<>'results' and (target<>utc_day or uid is null))
 then raise exception 'Poll unavailable';end if;
 select * into p from academy.pick_calendar where slot=(target-date '1970-01-01')%345;
 if not found or p.puzzle is distinct from puzzle_id then raise exception 'Poll unavailable';end if;
 if task='position' then return jsonb_build_object('fen',p.fen);end if;
 if task='record' then
   if uci is null or uci !~ '^[a-h][1-8][a-h][1-8][qrbn]?$' then raise exception 'Invalid move';end if;
   insert into academy.pick_choices values(target,uid,uci) on conflict(played_on,voter) do nothing;
 end if;
 select choice into own from academy.pick_choices where played_on=target and voter=uid;
 select count(*) into n from academy.pick_choices where played_on=target;
 if n>=3 then
  select jsonb_agg(to_jsonb(t) order by votes desc,move) into counts from (
   select choice as move,count(*) as votes from academy.pick_choices where played_on=target group by choice
  )t;
 end if;
 return jsonb_build_object('mine',own,'counts',counts,'total',case when n>=3 then n else null end,'open',target=utc_day);
end $$;
revoke all on function public.academy_pick(text,text,date,text,text) from public,anon,authenticated;
grant execute on function public.academy_pick(text,text,date,text,text) to service_role;
select cron.schedule('academy-pick-retention','21 0 * * *',
 $$delete from academy.pick_choices where played_on<(now() at time zone 'UTC')::date-30$$);
