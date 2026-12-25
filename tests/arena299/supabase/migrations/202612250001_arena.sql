begin;
create schema arena;
revoke all on schema arena from public, anon, authenticated;
create role arena_worker login noinherit;
create role arena_rating login noinherit;
grant usage on schema arena to arena_worker,arena_rating;

create table arena.players(
 id uuid primary key references auth.users on delete restrict,
 username text unique, title text, created_at timestamptz default now()
);
create table arena.ratings(
 player uuid references arena.players, seconds int not null,
 r double precision not null default 1200, rd double precision not null default 350,
 sigma double precision not null default .06, primary key(player,seconds),
 check(rd>0 and rd<=350 and sigma>0)
);
create table arena.queue(
 player uuid primary key references arena.players, seconds int not null,
 rated boolean not null, entered bigint not null, expires bigint not null
);
create table arena.games(
 id uuid primary key, white uuid not null references arena.players,
 black uuid not null references arena.players, state jsonb not null,
 created_at timestamptz default now(), finished timestamptz,
 rated_at timestamptz, archived_at timestamptz, check(white<>black),
 check(state->>'id'=id::text and state->>'white'=white::text and state->>'black'=black::text)
);
create index pending_ratings on arena.games(finished,id) where finished is not null and rated_at is null;
create table arena.seats(
 player uuid primary key references arena.players, game uuid not null references arena.games
);
create index game_seats on arena.seats(game);
create table arena.history(
 game uuid references arena.games, player uuid references arena.players,
 prior jsonb not null, updated jsonb not null, primary key(game,player)
);
create table arena.reviews(
 game uuid references arena.games, player uuid references arena.players,
 evidence jsonb not null, reviewed_at timestamptz, primary key(game,player)
);
grant select,insert on arena.players,arena.ratings,arena.reviews to arena_worker;
grant update(evidence) on arena.reviews to arena_worker;
grant select,insert,delete,update on arena.queue,arena.seats to arena_worker;
grant select,insert,update(state,finished) on arena.games to arena_worker;
grant select,update(rated_at,archived_at) on arena.games to arena_rating;
grant select,update on arena.ratings to arena_rating;
grant select,insert on arena.history to arena_rating;

create table public.arena_lessons(id bigint generated always as identity primary key,
 title text not null,content text not null,created_at timestamptz default now());
create table public.arena_puzzles(id bigint generated always as identity primary key,
 fen text not null,solution jsonb not null,rating int not null);
create table public.arena_progress(
 player uuid default auth.uid() references auth.users on delete cascade,
 item text check(length(item)<=128),completed_at timestamptz not null default now(),
 primary key(player,item)
);
alter table public.arena_lessons enable row level security;
alter table public.arena_puzzles enable row level security;
alter table public.arena_progress enable row level security;
revoke all on public.arena_lessons,public.arena_puzzles,public.arena_progress from public,anon,authenticated;
grant select on public.arena_lessons,public.arena_puzzles,public.arena_progress to authenticated;
grant insert(item) on public.arena_progress to authenticated;
create policy lessons_read on public.arena_lessons for select to authenticated using (true);
create policy puzzles_read on public.arena_puzzles for select to authenticated using (true);
create policy progress_read on public.arena_progress for select to authenticated using ((select auth.uid())=player);
create policy progress_add on public.arena_progress for insert to authenticated with check ((select auth.uid())=player);
alter publication supabase_realtime add table public.arena_progress;
insert into public.arena_lessons(title,content) values
 ('Find forcing moves','List checks first. For each check, test king escapes, captures and blocks before deciding it is mate.'),
 ('Protect the back rank','Before moving a rook away, look for an enemy entry square and give your king an escape if needed.');
insert into public.arena_puzzles(fen,solution,rating) values
 ('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2','["d8h4"]',700);
insert into storage.buckets(id,name,public) values ('arena-pgn','arena-pgn',false);
create policy read_own_arena_pgn on storage.objects for select to authenticated
 using(bucket_id='arena-pgn' and (storage.foldername(name))[1]=(select auth.uid())::text);
commit;
