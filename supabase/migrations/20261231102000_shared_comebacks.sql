-- Static GM Academy deployment. No changes to existing games, accounts or practice history.
create table public.comeback_challenges(
 id uuid constraint shared_comeback_pk primary key default gen_random_uuid(),
 creator_id uuid references gm.profiles(user_id) on delete set null,
 source_game_id uuid references gm.games(id) on delete set null,
 source_ply int check(source_ply > 0),
 fen text not null check(length(fen) between 15 and 110 and fen ~ '^([prnbqkPRNBQK1-8]+/){7}[prnbqkPRNBQK1-8]+ [wb] (-|[KQkq]+) (-|[a-h][36]) [0-9]+ [1-9][0-9]*$'),
 player_color text not null check(player_color in ('w','b')),
 eval_cp int not null check(eval_cp between -100000 and -1),
 -- Rough CP-only estimate. Survival below uses Stockfish WDL including draws.
 win_probability int generated always as (round(100.0/(1+exp(-eval_cp::float8/147)))::int) stored,
 survival_probability int not null check(survival_probability between 0 and 100),
 opening_name text check(length(opening_name) between 1 and 80),
 title text not null check(length(title) between 1 and 100),
 is_daily boolean not null default false,
 daily_date date,
 attempts_count bigint not null default 0,
 saves_count bigint not null default 0,
 created_at timestamptz not null default now(),
 check(is_daily=(daily_date is not null)),
 check(saves_count between 0 and attempts_count),
 check(is_daily or player_color<>split_part(fen,' ',2))
);
create unique index comeback_day on public.comeback_challenges(daily_date) where is_daily;
alter table public.comeback_challenges enable row level security;
revoke all on public.comeback_challenges from public,anon,authenticated;
grant select(id,fen,player_color,eval_cp,win_probability,survival_probability,opening_name,title,is_daily,daily_date,attempts_count,saves_count) on public.comeback_challenges to anon,authenticated;
create policy read_shared on public.comeback_challenges for select to anon,authenticated using(true);

-- One public challenge per post-move position. No names, comments or scoresheets.
create unique index shared_position on public.comeback_challenges(fen) where not is_daily;
create index shared_recent on public.comeback_challenges(created_at) where not is_daily;
create function public.publish_comeback(p_fen text,p_cp integer,p_odds integer,p_opening text)
returns uuid language plpgsql security definer set search_path='' as $$
declare k uuid; c text := case split_part(p_fen,' ',2) when 'b' then 'w' else 'b' end;
begin
 select id into k from public.comeback_challenges where fen=p_fen and not is_daily;
 if found then return k; end if;
 -- Bound new writes per minute across the public game-review tool.
 perform pg_advisory_xact_lock(353019);
 if exists(select 1 from public.comeback_challenges where not is_daily and created_at>now()-interval '1 minute' offset 119) then
   raise exception 'Please retry in a minute';
 end if;
 insert into public.comeback_challenges(fen,player_color,eval_cp,survival_probability,opening_name,title)
 values(p_fen,c,p_cp,p_odds,nullif(p_opening,''),'Can you save '||case c when 'w' then 'White' else 'Black' end||'?')
 on conflict(fen) where not is_daily do nothing returning id into k;
 if k is null then select id into strict k from public.comeback_challenges where fen=p_fen and not is_daily;end if;
 return k;
end$$;
revoke all on function public.publish_comeback(text,int,int,text) from public,anon,authenticated;
grant execute on function public.publish_comeback(text,int,int,text) to service_role;
create function public.record_comeback_attempt(challenge_id uuid,succeeded boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if succeeded is null then raise exception 'Missing result'; end if;
 update public.comeback_challenges set attempts_count=attempts_count+1,
 saves_count=saves_count+succeeded::int where id=challenge_id;
 if not found then raise exception 'Unknown challenge'; end if;
end$$;

-- Lazy UTC rotation. An editor can insert a featured row ahead of time.
create function public.daily_comeback() returns uuid language plpgsql security definer set search_path='' as $$
declare d date:=(now() at time zone 'UTC')::date; k uuid;
begin
 select id into k from public.comeback_challenges where daily_date=d and is_daily;
 if k is not null then return k; end if;
 insert into public.comeback_challenges(fen,player_color,eval_cp,survival_probability,opening_name,title,is_daily,daily_date)
 select pos,split_part(pos,' ',2),cp,odds,op,'A pawn down in the '||op,true,d from (values
(0, 'rnbqkb1r/pp2pp1p/3p1np1/8/3NP3/2N5/PPP3PP/R1BQKB1R w KQkq - 0 6', -148, 12, 'Sicilian Defense'),
(1, 'rnb1kbnr/ppp1ppp1/8/q7/3P4/2N5/PPP2PPP/R1BQKBNR b KQkq - 0 4', -122, 29, 'Scandinavian Defense'),
(2, 'rnbqkb1r/pppn1ppp/4p3/3pP3/3P4/2N5/P1P2PPP/R1BQKBNR w KQkq - 1 5', -142, 15, 'French Defense'),
(3, 'rnbqkb1r/ppp2ppp/8/3np3/8/2N3P1/1P1PPP1P/R1BQKBNR w KQkq - 0 5', -126, 25, 'English Opening'),
(4, 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2P2N2/P2P1PPP/RNBQK2R w KQkq - 1 5', -113, 37, 'Italian Game'),
(5, 'rnb1kbnr/1pp1pppp/8/q7/3P4/2N5/PPP2PPP/R1BQKBNR b KQkq - 0 4', -183, 3, 'Scandinavian Defense'),
(6, 'rnbqkb1r/pp2pp1p/3p1np1/8/3NP3/2N5/P1P2PPP/R1BQKB1R w KQkq - 0 6', -124, 27, 'Sicilian Defense')
 ) as pool(n,pos,cp,odds,op) where n=(d-date '2000-01-01')%7
 on conflict(daily_date) where is_daily do nothing;
 select id into strict k from public.comeback_challenges where daily_date=d and is_daily;
 return k;
end$$;
revoke all on function public.record_comeback_attempt(uuid,boolean),public.daily_comeback() from public,anon,authenticated;
grant execute on function public.record_comeback_attempt(uuid,boolean),public.daily_comeback() to anon,authenticated;
notify pgrst,'reload schema';
