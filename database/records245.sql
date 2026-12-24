-- Grandmaster Academy | Supabase PostgreSQL 17 | one-time additive design
-- Run in staging first. Does not import legacy progress or modify Auth.
create schema gm;
revoke all on schema gm from public, anon, authenticated;
grant usage on schema gm to authenticated, service_role;

create table gm.profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 handle text not null,
 training_rating smallint check (training_rating between 100 and 4000),
 time_zone text not null default 'UTC',
 created_at timestamptz not null default now()
);
create index profiles_handle on gm.profiles(lower(handle));

create table gm.curricula (
 id uuid primary key default gen_random_uuid(),
 slug text unique not null,
 title text not null,
 published boolean not null default false
);
create table gm.lessons (
 id uuid primary key default gen_random_uuid(),
 curriculum_id uuid not null references gm.curricula(id),
 position integer not null check (position > 0),
 title text not null,
 rating_floor smallint not null check (rating_floor between 100 and 4000),
 steps jsonb not null check (jsonb_typeof(steps)='array' and steps <> '[]'::jsonb),
 published boolean not null default false,
 unique(curriculum_id,position),
 unique(curriculum_id,id)
);
create table gm.puzzles (
 id uuid primary key default gen_random_uuid(),
 fen text not null check (btrim(fen)<>''),
 rating smallint not null check (rating between 0 and 5000),
 themes text[] not null default '{}',
 source_key text unique,
 published boolean not null default false
);
create index puzzles_band on gm.puzzles(rating,id) where published;
create index puzzles_themes on gm.puzzles using gin(themes) where published;
create table gm.solutions (
 puzzle_id uuid primary key references gm.puzzles(id) on delete cascade,
 lines jsonb not null check (jsonb_typeof(lines)='array' and lines <> '[]'::jsonb),
 explanation text
);
create table gm.lesson_puzzles (
 lesson_id uuid not null references gm.lessons(id) on delete cascade,
 puzzle_id uuid not null references gm.puzzles(id),
 position integer not null check (position>0),
 primary key(lesson_id,puzzle_id),
 unique(lesson_id,position)
);
create index lesson_puzzles_reverse on gm.lesson_puzzles(puzzle_id);

create table gm.enrollments (
 user_id uuid not null references gm.profiles(user_id) on delete cascade,
 curriculum_id uuid not null references gm.curricula(id),
 enrolled_at timestamptz not null default now(),
 primary key(user_id,curriculum_id)
);
create index enrollment_roster on gm.enrollments(curriculum_id);
create table gm.lesson_progress (
 user_id uuid not null,
 curriculum_id uuid not null,
 lesson_id uuid not null,
 step_index integer not null default 0 check (step_index>=0),
 mastery smallint not null default 0 check (mastery between 0 and 100),
 last_studied_at timestamptz not null default now(),
 completed_at timestamptz,
 next_review_at timestamptz,
 primary key(user_id,curriculum_id,lesson_id),
 foreign key(user_id,curriculum_id) references gm.enrollments on delete cascade,
 foreign key(curriculum_id,lesson_id) references gm.lessons(curriculum_id,id)
);
create index progress_lesson on gm.lesson_progress(curriculum_id,lesson_id);
create index progress_due on gm.lesson_progress(user_id,next_review_at) where next_review_at is not null;

create table gm.attempts (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references gm.profiles(user_id) on delete cascade,
 puzzle_id uuid not null references gm.puzzles(id),
 moves_uci text[] not null,
 solved boolean not null,
 elapsed_ms integer not null check (elapsed_ms>=0),
 attempted_at timestamptz not null default now(),
 unique(user_id,id)
);
create index attempts_history on gm.attempts(user_id,attempted_at desc,id desc);
create index attempts_puzzle on gm.attempts(puzzle_id,user_id,attempted_at desc);

-- Private history copy per player. Shared match_key pairs two copies when available.
create table gm.games (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references gm.profiles(user_id) on delete cascade,
 match_key text not null,
 opponent_id uuid references gm.profiles(user_id) on delete set null,
 side text not null check (side in ('white','black')),
 mode text not null check (mode in ('online','bot','practice','import')),
 rated boolean not null default false,
 time_control text,
 result text not null check (result in ('1-0','0-1','1/2-1/2','*')),
 pgn text check (btrim(pgn)<>''),
 finished_at timestamptz not null,
 check (opponent_id is distinct from user_id),
 unique(user_id,match_key),
 unique(user_id,id)
);
create index games_history on gm.games(user_id,finished_at desc,id desc);
create index games_opponent on gm.games(opponent_id) where opponent_id is not null;
create table gm.game_moves (
 game_id uuid not null references gm.games(id) on delete cascade,
 ply integer not null check (ply>0),
 uci text not null,
 san text,
 clock_ms integer check (clock_ms>=0),
 eval_cp integer,
 mate_in integer,
 check (num_nonnulls(eval_cp,mate_in)<=1),
 primary key(game_id,ply)
);
create table gm.feedback (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references gm.profiles(user_id) on delete cascade,
 game_id uuid,
 ply integer,
 attempt_id uuid,
 curriculum_id uuid,
 lesson_id uuid,
 model text not null,
 prompt_version text not null,
 rating_snapshot smallint,
 advice text not null check (btrim(advice)<>''),
 created_at timestamptz not null default now(),
 check (num_nonnulls(game_id,attempt_id,lesson_id)=1),
 check ((lesson_id is null)=(curriculum_id is null)),
 check (ply is null or game_id is not null),
 foreign key(user_id,game_id) references gm.games(user_id,id) on delete cascade,
 foreign key(game_id,ply) references gm.game_moves on delete cascade,
 foreign key(user_id,attempt_id) references gm.attempts(user_id,id) on delete cascade,
 foreign key(user_id,curriculum_id,lesson_id) references gm.lesson_progress on delete cascade
);
create index feedback_history on gm.feedback(user_id,created_at desc,id desc);
create index feedback_move on gm.feedback(game_id,ply) where game_id is not null;
create index feedback_attempt on gm.feedback(attempt_id) where attempt_id is not null;
create index feedback_lesson on gm.feedback(user_id,curriculum_id,lesson_id) where lesson_id is not null;

create table gm.subscriptions (
 user_id uuid not null references gm.profiles(user_id) on delete cascade,
 topic text not null check (topic in ('daily_puzzle','weekly_report','academy_news')),
 channel text not null check (channel in ('email','push','in_app')),
 opted_in_at timestamptz not null default now(),
 opted_out_at timestamptz,
 check (opted_out_at is null or opted_out_at>=opted_in_at),
 primary key(user_id,topic,channel)
);
create index subscriptions_active on gm.subscriptions(topic,channel,user_id) where opted_out_at is null;

revoke all on all tables in schema gm from public, anon, authenticated, service_role;
grant select,insert,update,delete on all tables in schema gm to service_role;
alter table gm.profiles enable row level security;
grant select on gm.profiles to authenticated;
create policy read_profiles on gm.profiles for select to authenticated
 using (user_id=(select auth.uid()));
alter table gm.curricula enable row level security;
grant select on gm.curricula to authenticated;
create policy read_curricula on gm.curricula for select to authenticated
 using (published);
alter table gm.lessons enable row level security;
grant select on gm.lessons to authenticated;
create policy read_lessons on gm.lessons for select to authenticated
 using (published and exists (select 1 from gm.curricula c where c.id=lessons.curriculum_id));
alter table gm.puzzles enable row level security;
grant select on gm.puzzles to authenticated;
create policy read_puzzles on gm.puzzles for select to authenticated
 using (published);
alter table gm.solutions enable row level security;
alter table gm.lesson_puzzles enable row level security;
grant select on gm.lesson_puzzles to authenticated;
create policy read_lesson_puzzles on gm.lesson_puzzles for select to authenticated
 using (exists (select 1 from gm.lessons l where l.id=lesson_puzzles.lesson_id)
 and exists (select 1 from gm.puzzles p where p.id=lesson_puzzles.puzzle_id));
alter table gm.enrollments enable row level security;
grant select on gm.enrollments to authenticated;
create policy read_enrollments on gm.enrollments for select to authenticated
 using (user_id=(select auth.uid()));
alter table gm.lesson_progress enable row level security;
grant select on gm.lesson_progress to authenticated;
create policy read_lesson_progress on gm.lesson_progress for select to authenticated
 using (user_id=(select auth.uid()));
alter table gm.attempts enable row level security;
grant select on gm.attempts to authenticated;
create policy read_attempts on gm.attempts for select to authenticated
 using (user_id=(select auth.uid()));
alter table gm.games enable row level security;
grant select on gm.games to authenticated;
create policy read_games on gm.games for select to authenticated
 using (user_id=(select auth.uid()));
alter table gm.game_moves enable row level security;
grant select on gm.game_moves to authenticated;
create policy read_game_moves on gm.game_moves for select to authenticated
 using (exists (select 1 from gm.games g where g.id=game_moves.game_id));
alter table gm.feedback enable row level security;
grant select on gm.feedback to authenticated;
create policy read_feedback on gm.feedback for select to authenticated
 using (user_id=(select auth.uid()));
alter table gm.subscriptions enable row level security;
grant select on gm.subscriptions to authenticated;
create policy read_subscriptions on gm.subscriptions for select to authenticated
 using (user_id=(select auth.uid()));

-- Include untouched lessons in the denominator. An empty course yields NULL percent.
create view gm.curriculum_progress with (security_invoker=true) as
select e.user_id,e.curriculum_id,count(l.id) as total_lessons,
 count(p.completed_at) as completed_lessons,
 round(100.0*count(p.completed_at)/nullif(count(l.id),0),1) as percent_complete
from gm.enrollments e join gm.curricula c on c.id=e.curriculum_id and c.published
left join gm.lessons l on l.curriculum_id=e.curriculum_id and l.published
left join gm.lesson_progress p on p.user_id=e.user_id
 and p.curriculum_id=e.curriculum_id and p.lesson_id=l.id
group by e.user_id,e.curriculum_id;
revoke all on gm.curriculum_progress from public,anon,authenticated,service_role;
grant select on gm.curriculum_progress to authenticated,service_role;

-- Private API only. Existing auth, ladder, snapshots and quiz records remain authoritative.
revoke usage on schema gm from authenticated;
alter table gm.lessons add column slug text unique;
insert into gm.curricula(slug,title,published) values ('practice243','Practice plan',true);
insert into gm.lessons(curriculum_id,slug,position,title,rating_floor,steps,published)
select c.id,t.slug,t.n,t.title,t.rating,jsonb_build_array(jsonb_build_object('fen',t.fen,'prompt',t.prompt)),true
from gm.curricula c cross join (values
('first-capture',1,'Take an undefended queen',100,'6k1/8/8/3q4/8/8/3R4/6K1 w - - 0 1','Your rook can travel along a file until it reaches another piece. Scan up the d-file. Which enemy piece has no defender?'),
('castle',2,'Castle into safety',400,'r1bqkbnr/pppp1pp1/2n4p/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4','The bishop and knight have left the kingside. Check the king’s starting square, the square it crosses and the landing square. Move the king two squares toward the rook.'),
('back-rank',3,'Seal the back rank',600,'6k1/5ppp/8/8/8/8/4R3/6K1 w - - 0 1','Look at the three pawns around the black king. They stop it stepping forward. Which rook check also covers both sideways escapes?'),
('knight-fork',4,'Save a draw with a fork',800,'3r3k/8/4K3/4N3/8/8/8/8 w - - 0 1','A knight can check and attack a rook at the same time. Find a checking square protected by the white king that also attacks d8.'),
('remove-guard',5,'Remove the guard',1000,'6k1/5ppp/8/8/3q4/5n2/6BK/R2R4 w - - 0 1','Black’s knight checks your king and guards the queen on d4. Capture the checking piece with your bishop, then look up the d-file.'),
('promotion',6,'Avoid a stalemate',1200,'8/k1P5/2K5/8/8/8/8/8 w - - 0 1','A queen would cover the eighth rank and the diagonal through b7 to a6. The white king already controls b6 and b7. Promote to a piece that wins while leaving Black an escape.'),
('deflection',7,'Remove the back-rank defender',1400,'4r1k1/5ppp/8/8/8/8/4Q3/4R1K1 w - - 0 1','A rook guards Black’s back rank. Your queen stands in front of a rook on the same file. Capture the defender with check.'),
('black-counter',8,'Counterattack with Black',1600,'6k1/8/8/8/3n4/8/7R/4K3 b - - 0 1','Study the position from Black’s side. The white king and rook are exposed. Find a knight check that also attacks the rook.'),
('underpromotion',9,'Promote with tempo',1800,'8/1P1k4/r7/8/8/8/8/6K1 w - - 0 1','Look for a promotion that checks the king on d7 and attacks the rook on a6. The most valuable piece is not always the one that checks.'),
('smother',10,'Finish a smothered mate',2000,'6rk/6pp/7N/8/8/8/8/6K1 w - - 0 1','The king on h8 is surrounded by friendly pieces. A line check can be blocked, but a knight can jump over the blockade. Find the finish.')
) t(slug,n,title,rating,fen,prompt) join gma_access.lessons a on a.slug=t.slug;
insert into gm.puzzles(fen,rating,themes,source_key,published)
select fen,rating,array[phase], 'rush:'||id,true from academy.rush_bank;
insert into gm.solutions(puzzle_id,lines)
select p.id,jsonb_build_array(b.line) from gm.puzzles p join academy.rush_bank b on p.source_key='rush:'||b.id;
insert into gm.puzzles(fen,rating,source_key,published)
select steps->0->>'fen',rating_floor,'lesson:'||slug,true from gm.lessons;
insert into gm.solutions(puzzle_id,lines,explanation)
select p.id,jsonb_build_array(array[a.move]),a.answer from gm.puzzles p join gma_access.lessons a on p.source_key='lesson:'||a.slug;
insert into gm.lesson_puzzles select l.id,p.id,1 from gm.lessons l join gm.puzzles p on p.source_key='lesson:'||l.slug;
create index games_source245 on gm.games(match_key);
create unique index feedback_review245 on gm.feedback(user_id,game_id,model,prompt_version) where game_id is not null and ply is null;

create function gm.refresh245(who uuid) returns void language plpgsql set search_path='' as $$
begin
 insert into gm.profiles(user_id,handle,training_rating)
 select who,p.handle,least(4000,greatest(100,p.rating)) from academy.players p where p.id='u:'||who::text
 on conflict(user_id) do update set handle=excluded.handle,training_rating=excluded.training_rating
 where (gm.profiles.handle,gm.profiles.training_rating) is distinct from (excluded.handle,excluded.training_rating);
 if not exists(select from gm.profiles where user_id=who) then raise exception 'Player profile required';end if;
 insert into gm.enrollments(user_id,curriculum_id) select who,id from gm.curricula where slug='practice243' on conflict do nothing;
 insert into gm.lesson_progress(user_id,curriculum_id,lesson_id,last_studied_at,completed_at,next_review_at,mastery)
 select who,l.curriculum_id,l.id,r.studied,r.studied,r.studied+interval '1 day',100
 from gma_access.results r join gm.lessons l on l.slug=r.lesson where r.pupil=who
 on conflict(user_id,curriculum_id,lesson_id) do update set last_studied_at=excluded.last_studied_at,
 next_review_at=excluded.next_review_at where gm.lesson_progress.last_studied_at<excluded.last_studied_at;
 with added as (
 insert into gm.games(user_id,match_key,side,mode,rated,time_control,result,finished_at)
 select who,'online:'||g.id,case when g.w='u:'||who then 'white' else 'black' end,'online',g.rated,
 g.seconds||'+'||g.inc,g.result,g.stamp from academy.games g
 where (g.w='u:'||who or g.b='u:'||who) and g.result in ('1-0','0-1','1/2-1/2')
 and not exists(select from gm.games existing where existing.user_id=who and existing.match_key='online:'||g.id)
 on conflict(user_id,match_key) do nothing returning id,match_key)
 insert into gm.game_moves(game_id,ply,uci)
 select a.id,m.n,m.move from added a join academy.games g on a.match_key='online:'||g.id
 cross join lateral unnest(g.moves) with ordinality m(move,n);
end $$;
revoke all on function gm.refresh245(uuid) from public,anon,authenticated;
select gm.refresh245(u.id) from auth.users u join academy.players p on p.id='u:'||u.id;
update gm.games t set opponent_id=o.user_id from gm.games o where o.match_key=t.match_key and t.user_id<>o.user_id;

-- Abort the entire installation on incomplete source mappings.
do $$
begin
 if (select count(*) from gm.lessons)<>10
 or (select count(*) from gm.solutions)<>(select count(*)+10 from academy.rush_bank)
 or (select count(*) from gm.lesson_progress)<>(select count(*) from gma_access.results)
 or exists(select from academy.games g join gm.profiles p on 'u:'||p.user_id in(g.w,g.b)
 where g.result in ('1-0','0-1','1/2-1/2') and not exists(
 select from gm.games t where t.user_id=p.user_id and t.match_key='online:'||g.id
 and (select count(*) from gm.game_moves m where m.game_id=t.id)=cardinality(g.moves)))
 then raise exception 'Source reconciliation failed';end if;
end $$;

create function public.academy_records245(op text default 'read',args jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); gid uuid; moves text[]; note text; target uuid; correct boolean;
begin
 if not coalesce(gma_access.valid_user(),false) or me is null or length(args::text)>65536 then raise exception 'Session or input invalid';end if;
 if op in ('read','review') or not exists(select from gm.profiles where user_id=me) then
  perform gm.refresh245(me);
 end if;
 if op='preference' then
  if args->>'topic' not in ('weekly_report','daily_puzzle') or jsonb_typeof(args->'enabled') is distinct from 'boolean' then raise exception 'Invalid preference';end if;
  if (args->>'enabled')::boolean then
   insert into gm.subscriptions(user_id,topic,channel) values(me,args->>'topic','in_app')
   on conflict(user_id,topic,channel) do update set opted_out_at=null,opted_in_at=now() where gm.subscriptions.opted_out_at is not null;
  else
   update gm.subscriptions set opted_out_at=greatest(now(),opted_in_at) where user_id=me and topic=args->>'topic' and channel='in_app' and opted_out_at is null;
  end if;
 elsif op='attempt' then
  select p.id,(s.lines->0->>0=args->>'move') into strict target,correct
  from gm.puzzles p join gm.solutions s on s.puzzle_id=p.id where p.source_key='lesson:'||(args->>'slug');
  if (args->>'move') !~ '^[a-h][1-8][a-h][1-8][qrbn]?$' then raise exception 'Invalid move';end if;
  insert into gm.attempts(id,user_id,puzzle_id,moves_uci,solved,elapsed_ms)
  values((args->>'id')::uuid,me,target,array[args->>'move'],correct,(args->>'ms')::int) on conflict do nothing;
  return jsonb_build_object('solved',correct);
 elsif op='review' then
  -- Private client analysis never feeds ratings, official results or staff reports.
  note:=left(args->>'summary',3000);
  if jsonb_array_length(args->'moves') not between 1 and 600 or args->>'side' not in ('white','black') or args->>'pgn' is null then raise exception 'Invalid review';end if;
  select array_agg(x->>'uci' order by n) into moves from jsonb_array_elements(args->'moves') with ordinality m(x,n);
  if moves is null or exists(select from unnest(moves) m where m is null or m !~ '^[a-h][1-8][a-h][1-8][qrbn]?$') then raise exception 'Invalid moves';end if;
  insert into gm.games(user_id,match_key,side,mode,result,pgn,finished_at)
  values(me,'review:'||md5(args->>'pgn')||(args->>'side'),args->>'side','import','*',args->>'pgn',now())
  on conflict(user_id,match_key) do update set pgn=excluded.pgn returning id into gid;
  insert into gm.game_moves(game_id,ply,uci,san) select gid,n,x->>'uci',x->>'san'
  from jsonb_array_elements(args->'moves') with ordinality m(x,n) on conflict do nothing;
  insert into gm.feedback(user_id,game_id,model,prompt_version,rating_snapshot,advice)
  select me,gid,'Local engine','practice243',training_rating,note from gm.profiles where user_id=me
  on conflict(user_id,game_id,model,prompt_version) where game_id is not null and ply is null
  do update set advice=excluded.advice,created_at=now(),rating_snapshot=excluded.rating_snapshot;
  return '{"saved":true}'::jsonb;
 elsif op='moves' then
  return (select jsonb_agg(m.uci order by m.ply) from gm.game_moves m join gm.games g on g.id=m.game_id where g.user_id=me and g.id=(args->>'id')::uuid);
 elsif op is distinct from 'read' then raise exception 'Unknown request';end if;
 return jsonb_build_object(
 'progress',(select to_jsonb(v)-'user_id'-'curriculum_id' from gm.curriculum_progress v join gm.curricula c on c.id=v.curriculum_id where user_id=me and c.slug='practice243'),
 'due',(select jsonb_agg(l.slug order by p.next_review_at) from gm.lesson_progress p join gm.lessons l on l.id=p.lesson_id where p.user_id=me and p.next_review_at<=now() and l.published),
 'solved',(select count(*) from gm.attempts where user_id=me and solved),
 'week',(select count(*) from gm.attempts where user_id=me and attempted_at>=now()-interval '7 days'),
 'weeklyGames',(select count(*) from gm.games where user_id=me and mode='online' and finished_at>=now()-interval '7 days'),
 'topics',(select jsonb_agg(topic) from gm.subscriptions where user_id=me and channel='in_app' and opted_out_at is null),
 'games',(select jsonb_agg(t order by finished_at desc,id desc) from (select id,finished_at,side,result,time_control from gm.games where user_id=me and mode='online' order by finished_at desc,id desc limit 10)t),
 'notes',(select jsonb_agg(t order by created_at desc) from (select advice,created_at from gm.feedback where user_id=me order by created_at desc limit 3)t));
end $$;
revoke all on function public.academy_records245(text,jsonb) from public,anon;
grant execute on function public.academy_records245(text,jsonb) to authenticated;
