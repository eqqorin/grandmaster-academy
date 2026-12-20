-- A fixed, privately shuffled bank. No player names or external game IDs.
create table academy.guess_games(
 id uuid primary key default gen_random_uuid(),
 w smallint not null check(w between 400 and 3000),
 b smallint not null check(b between 400 and 3000),
 kind text not null check(kind in ('Blitz','Rapid')),
 clock text not null check(clock ~ '^[0-9]{1,4}[+][0-9]{1,3}$'),
 result text not null check(result in ('1-0','0-1','1/2-1/2')),
 line text not null unique check(length(line) between 1 and 900)
);
create table academy.guess_answers(
 player text not null references academy.players(id) on delete cascade,
 played_on date not null,
 game uuid not null references academy.guess_games(id),
 w smallint not null check(w between 400 and 3000),
 b smallint not null check(b between 400 and 3000),
 points smallint not null check(points between 0 and 1000),
 primary key(player,played_on)
);
create index guess_answers_game on academy.guess_answers(game);
alter table academy.guess_games enable row level security;
alter table academy.guess_answers enable row level security;
revoke all on academy.guess_games,academy.guess_answers from public,anon,authenticated,service_role;
create policy private_replays on academy.guess_games for all to anon,authenticated using(false) with check(false);
create policy personal_guesses on academy.guess_answers for all to anon,authenticated using(false) with check(false);

create function public.academy_guess_elo(
 challenge_day date default null, white_guess integer default null, black_guess integer default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor text:='u:'||auth.uid()::text;
 utc_now timestamp:=clock_timestamp() at time zone 'UTC';
 today_utc date:=utc_now::date;
 rounds integer;
 g academy.guess_games;
 a academy.guess_answers;
 stats jsonb;
begin
 if (public.academy_membership()->>'handle') is null then raise exception 'Sign in'; end if;
 if not academy.consume('guess88:'||actor,45,interval '1 minute') then return '{"error":"limit"}';end if;
 if challenge_day is null then
    if white_guess is not null or black_guess is not null then raise exception 'Missing challenge date';end if;
 elsif challenge_day<>today_utc then return '{"error":"expired"}';
 elsif white_guess is null or black_guess is null or white_guess not between 400 and 3000 or black_guess not between 400 and 3000 then
    raise exception 'Invalid estimates';
 end if;
 select count(*) into rounds from academy.guess_games;
 if rounds=0 then return '{"error":"unavailable"}';end if;
 -- One UTC game for everyone. UUID order is random and fixed after import.
 select * into strict g from academy.guess_games order by id
 offset mod(today_utc-date '2020-01-01',rounds) limit 1;
 if challenge_day is not null then
    insert into academy.guess_answers(player,played_on,game,w,b,points)
    values(actor,today_utc,g.id,white_guess,black_guess,
      greatest(0,1000-(abs(white_guess-g.w)+abs(black_guess-g.b)+1)/2))
    on conflict(player,played_on) do nothing;
 end if;
 -- Return the committed answer even when a duplicate raced from another device.
 select * into a from academy.guess_answers where player=actor and played_on=today_utc;
 if a.game is not null and a.game<>g.id then
    select * into strict g from academy.guess_games where id=a.game;
 end if;
 select jsonb_build_object('played',count(*),'best',max(points),
   'streak',count(*) filter(where played_on=(case when a.game is null then today_utc-1 else today_utc end)-days_back))
 into stats from (
    select played_on,points,(row_number() over(order by played_on desc)-1)::integer days_back
    from academy.guess_answers where player=actor and played_on<=today_utc
 ) r;
 return jsonb_build_object('day',today_utc,'kind',g.kind,'clock',g.clock,'line',g.line,
   'result',g.result,'stats',stats,'secondsLeft',ceil(extract(epoch from (today_utc+1-utc_now))),
   'answer',case when a.game is not null then
     jsonb_build_object('white',g.w,'black',g.b,'yourWhite',a.w,'yourBlack',a.b,'points',a.points)
   end);
end $$;
revoke all on function public.academy_guess_elo(date,integer,integer) from public,anon,authenticated;
grant execute on function public.academy_guess_elo(date,integer,integer) to authenticated;
