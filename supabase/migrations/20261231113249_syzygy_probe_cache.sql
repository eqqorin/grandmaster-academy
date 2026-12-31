-- Only public chess positions. No account IDs, client headers or history.
create table public.syzygy_probe_cache (
  fen text primary key check (length(fen) between 15 and 110),
  payload jsonb not null check (
    jsonb_typeof(payload) = 'object' and payload ? 'fen' and payload->>'fen' = fen
    and octet_length(payload::text) <= 32768
  ),
  expires_at timestamptz not null default (now() + interval '365 days')
);
alter table public.syzygy_probe_cache enable row level security;
revoke all on public.syzygy_probe_cache from public, anon, authenticated;
grant select, insert, update on public.syzygy_probe_cache to service_role;
create index syzygy_expiry on public.syzygy_probe_cache (expires_at);
