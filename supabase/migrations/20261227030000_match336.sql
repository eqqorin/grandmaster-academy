-- Keep expired, private and completed games out of the open-seat index.
-- queue_choice94 still locks the selected row and checks the full eligibility rules.
create index match336_open on academy.games(seconds,inc,stamp,id)
  where kind='queue' and b is null and reserved is null and result is null;

-- Disposable audience leases. Never send viewer identities to other clients.
create unlogged table academy.audience336 (
  viewer uuid primary key,
  board text not null,
  seen timestamptz not null
);
alter table academy.audience336 enable row level security;
revoke all on academy.audience336 from public,anon,authenticated;
create index audience336_board on academy.audience336(board,seen);
create index audience336_expiry on academy.audience336(seen);

-- Same public projection and eligibility as academy_watch. The existing read
-- stays unchanged for guests, previews and older installed clients.
create function public.academy_spectate336(board_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  snapshot jsonb;
  t timestamptz := statement_timestamp();
  audience integer;
begin
  if actor is null or board_key is null or board_key !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid spectator request';
  end if;
  snapshot := public.academy_watch(board_key,0);
  if (snapshot #>> '{games,0,key}') is distinct from board_key then return snapshot; end if;
  -- One viewer per account even with duplicate tabs. Limit writes to once
  -- per 10 seconds for an unchanged board, with 25 seconds of visibility.
  insert into academy.audience336 as a(viewer,board,seen) values(actor,board_key,t)
    on conflict(viewer) do update set board=excluded.board,seen=excluded.seen
    where a.seen<t and (a.board<>excluded.board or a.seen<=t-interval '10 seconds');
  delete from academy.audience336 where viewer in (
    select viewer from academy.audience336 where seen<t-interval '25 seconds'
    order by seen limit 32 for update skip locked
  );
  select count(*) into audience from academy.audience336
    where board=board_key and seen>=t-interval '25 seconds';
  return snapshot || jsonb_build_object('watching',audience);
end $$;
revoke all on function public.academy_spectate336(text) from public,anon,authenticated;
grant execute on function public.academy_spectate336(text) to authenticated;
