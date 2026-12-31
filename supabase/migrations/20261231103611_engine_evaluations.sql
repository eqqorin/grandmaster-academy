-- Opt-in browser labels for offline training. No account or game identifiers.
-- Existing Academy dependencies: gma_access.valid_user() and academy.consume().
create table academy.engine_evaluations (
  id bigint generated always as identity primary key,
  recorded_at timestamptz not null default now(),
  fen text not null check (length(fen) between 15 and 120 and
    fen ~ '^([prnbqkPRNBQK1-8]{1,8}/){7}[prnbqkPRNBQK1-8]{1,8} [wb] (-|K?Q?k?q?) (-|[a-h][36]) [0-9]{1,6} [1-9][0-9]{0,8}$'),
  engine text not null check (engine in ('Stockfish 19 Lite', 'Stockfish 19 Full')),
  depth integer not null check (depth between 6 and 18),
  multi_pv integer not null check (multi_pv between 1 and 10),
  score_cp integer check (score_cp between -100000 and 100000),
  mate_in integer check (mate_in between -1000 and 1000 and mate_in <> 0),
  pv text[] not null check (array_ndims(pv) = 1 and array_lower(pv, 1) = 1 and cardinality(pv) between 1 and 150),
  best_move text not null check (best_move = pv[1]),
  check (num_nonnulls(score_cp, mate_in) = 1),
  unique nulls not distinct (fen, engine, depth, multi_pv, score_cp, mate_in, pv)
);
comment on table academy.engine_evaluations is
  'Opt-in, client-reported training samples. Verify labels independently before training.';
comment on column academy.engine_evaluations.score_cp is 'Centipawns from the side to move in fen.';
comment on column academy.engine_evaluations.mate_in is 'Signed moves to mate from that same perspective.';
alter table academy.engine_evaluations enable row level security;
revoke all on academy.engine_evaluations from public, anon, authenticated;
create policy engine_private on academy.engine_evaluations
  for all to anon, authenticated using (false) with check (false);

-- The private writer alone can touch the quota and table. Clients have no
-- table privileges, no read endpoint and no way to supply a player ID.
create function academy.log_engine_evaluation(
  p_fen text, p_engine text, p_depth integer, p_multi_pv integer,
  p_score_cp integer, p_mate_in integer, p_pv text[], p_best_move text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  board text := split_part(p_fen, ' ', 1);
begin
  if actor is null or not coalesce(gma_access.valid_user(), false) then
    raise insufficient_privilege;
  end if;
  if not coalesce(academy.consume('engine-eval:' || actor::text, 30, interval '1 minute'), false) then
    return false;
  end if;
  if octet_length(p_fen) > 120 or p_fen like '%  %'
     or regexp_count(board, 'K') <> 1 or regexp_count(board, 'k') <> 1
     or board ~ '[1-8][1-8]'
     or exists (
       select from unnest(string_to_array(board, '/')) as rank(row_fen)
       where (select sum(case when piece ~ '^[1-8]$' then piece::int else 1 end)
              from unnest(string_to_array(row_fen, null)) as chars(piece)) <> 8
     )
     or cardinality(p_pv) not between 1 and 150
     or exists (select from unnest(p_pv) m where m is null or m !~ '^[a-h][1-8][a-h][1-8][qrbn]?$')
  then raise invalid_parameter_value; end if;

  insert into academy.engine_evaluations
    (fen, engine, depth, multi_pv, score_cp, mate_in, pv, best_move)
  values (p_fen, p_engine, p_depth, p_multi_pv, p_score_cp, p_mate_in, p_pv, p_best_move)
  on conflict do nothing;
  return true;
end $$;

create function public.log_engine_evaluation(
  p_fen text, p_engine text, p_depth integer, p_multi_pv integer,
  p_score_cp integer, p_mate_in integer, p_pv text[], p_best_move text
) returns boolean language sql security invoker set search_path = '' as $$
  select academy.log_engine_evaluation($1, $2, $3, $4, $5, $6, $7, $8)
$$;
revoke all on function academy.log_engine_evaluation(text,text,integer,integer,integer,integer,text[],text),
  public.log_engine_evaluation(text,text,integer,integer,integer,integer,text[],text)
  from public, anon, authenticated;
grant execute on function academy.log_engine_evaluation(text,text,integer,integer,integer,integer,text[],text),
  public.log_engine_evaluation(text,text,integer,integer,integer,integer,text[],text)
  to authenticated;
notify pgrst, 'reload schema';
