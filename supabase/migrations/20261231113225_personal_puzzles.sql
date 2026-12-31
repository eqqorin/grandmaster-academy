-- The game source can be a GM Academy UUID or a stable local PGN fingerprint.
create table public.personal_puzzles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  source_game_id text not null check (length(source_game_id) between 1 and 96),
  slot smallint not null check (slot in (1,2)),
  fen text not null check (length(fen) between 15 and 160),
  solution_pv text[] not null check (
    array_ndims(solution_pv)=1 and cardinality(solution_pv) between 1 and 96
    and array_position(solution_pv,null) is null
    and array_to_string(solution_pv,' ') ~ '^[a-h][1-8][a-h][1-8][qrbn]?( [a-h][1-8][a-h][1-8][qrbn]?)*$'
  ),
  theme_tag text not null check (length(theme_tag) between 1 and 48),
  rating_estimate smallint not null check (rating_estimate between 100 and 3200),
  solved_count integer not null default 0 check (solved_count>=0),
  next_review_at timestamptz not null default now(),
  unique(user_id,source_game_id,slot),
  unique(user_id,fen)
);
create index personal_puzzles_due on public.personal_puzzles(user_id,next_review_at);
alter table public.personal_puzzles enable row level security;
revoke all on public.personal_puzzles from public,anon,authenticated;
grant select,insert(user_id,source_game_id,slot,fen,solution_pv,theme_tag,rating_estimate),
      update(solved_count,next_review_at) on public.personal_puzzles to authenticated;
create policy puzzle_owner on public.personal_puzzles for all to authenticated
  using (user_id=(select auth.uid()) and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false')
  with check (user_id=(select auth.uid()) and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false');

-- A repeated submission for the same due date cannot double-count a solve.
create function public.review_personal_puzzle(p_id uuid,p_due timestamptz,p_move text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare puzzle public.personal_puzzles; correct boolean; due timestamptz;
begin
  select * into puzzle from public.personal_puzzles where id=p_id
    and user_id=(select auth.uid()) and next_review_at=p_due and next_review_at<=now()
    for update;
  if not found then raise exception 'Puzzle is not due'; end if;
  correct:=coalesce(puzzle.solution_pv[1]=p_move,false);
  due:=now()+case when not correct then interval '10 minutes'
    else make_interval(days=>(array[1,3,7,14,30])[least(puzzle.solved_count,4)+1]) end;
  update public.personal_puzzles set solved_count=least(solved_count,2147483646)+correct::integer,
    next_review_at=due where id=p_id;
  return jsonb_build_object('correct',correct,'next_review_at',due);
end $$;
revoke all on function public.review_personal_puzzle(uuid,timestamptz,text) from public,anon;
grant execute on function public.review_personal_puzzle(uuid,timestamptz,text) to authenticated;

-- PostgREST defaults to a primary-key conflict target. Cover both unique
-- constraints explicitly with a targetless INSERT so retries preserve progress.
create function public.save_personal_puzzles(p_puzzles jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare saved integer;
begin
  if jsonb_typeof(p_puzzles)<>'array' or jsonb_array_length(p_puzzles) not between 1 and 2
     then raise exception 'Expected one or two puzzles'; end if;
  insert into public.personal_puzzles(user_id,source_game_id,slot,fen,solution_pv,theme_tag,rating_estimate)
    select user_id,source_game_id,slot,fen,solution_pv,theme_tag,rating_estimate
    from jsonb_to_recordset(p_puzzles)
      as p(user_id uuid,source_game_id text,slot smallint,fen text,solution_pv text[],theme_tag text,rating_estimate smallint)
    on conflict do nothing;
  get diagnostics saved = row_count;
  return saved;
end $$;
revoke all on function public.save_personal_puzzles(jsonb) from public,anon;
grant execute on function public.save_personal_puzzles(jsonb) to authenticated;
