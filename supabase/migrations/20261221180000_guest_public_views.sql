-- Visitors can read the same public matchmaking boards, finished queue games,
-- handle flags and Rush standings already displayed to signed-in spectators.
-- No private challenges, game seats, underlying table access or writes.
grant execute on function public.academy_watch(text,integer),
  public.academy_players(text,text,integer,text), public.academy_flags(text[]),
  public.rush_board(text,text) to anon;
