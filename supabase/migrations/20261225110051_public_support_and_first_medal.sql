-- GM Academy. Apply once as migration owner, after academy-records258.sql.
-- Prerequisites on the Academy project: auth, gma_access and pg_cron.
begin;
set local lock_timeout = '3s';
set local search_path = '';

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users(id) on delete set null,
  page_url text not null check (
    length(page_url) <= 512 and page_url ~ '^https://gmacademy[.]app/([A-Za-z0-9_-]+/)*$'
  ),
  category text not null check (category in
    ('Bug Report','Stockfish / Board Issue','Account Help','General Feedback')),
  message text not null check (char_length(message) between 1 and 4000 and message ~ '[^[:space:]]'),
  reply_email text check (char_length(reply_email) <= 254 and
    reply_email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  created_at timestamptz not null default now()
);
create index support_tickets_recent on public.support_tickets (created_at desc,id desc);
create index support_tickets_user on public.support_tickets (user_id) where user_id is not null;
alter table public.support_tickets enable row level security;
revoke all on public.support_tickets from public, anon, authenticated;
grant insert (user_id,page_url,category,message,reply_email)
  on public.support_tickets to anon, authenticated;
grant select on public.support_tickets to authenticated;
create policy submit_support_ticket on public.support_tickets
  for insert to anon, authenticated
  with check (user_id is not distinct from (select auth.uid()));
-- Both checks are server controlled. A live, confirmed account and staff
-- membership are required even for the author of the ticket.
create policy staff_read_support on public.support_tickets
  for select to authenticated
  using ((select gma_access.valid_user()) and (select gma_access.record_admin()));

-- Non-rated public lessons. Only the two known solutions are accepted.
-- The primary key makes retries and an existing-account import idempotent.
create table public.first_mates (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  solution text not null check (solution in ('h5f7','e1e8')),
  medal text not null default 'First checkmate' check (medal='First checkmate'),
  solved_at timestamptz not null default now(),
  primary key (user_id,solution)
);
alter table public.first_mates enable row level security;
revoke all on public.first_mates from public, anon, authenticated;
grant insert (solution), select on public.first_mates to authenticated;
create policy own_mate_insert on public.first_mates for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy own_mate_read on public.first_mates for select to authenticated
  using (user_id = (select auth.uid()));
create index first_mates_expiry on public.first_mates(solved_at);

-- Clean up only these records. Never remove an Auth identity or member history.
select cron.schedule('gm-academy-public-retention', '30 5 * * *', $job$
  delete from public.support_tickets where created_at < now() - interval '90 days';
  delete from public.first_mates m using auth.users u
    where m.user_id=u.id and u.is_anonymous and m.solved_at < now() - interval '30 days';
$job$);
-- Existing installations already ran the original welcome and reviewer SQL.
-- Change only their generated brand text, preserving signatures and grants.
do $brand$
declare fn regprocedure; definition text;
begin
  foreach fn in array array[to_regprocedure('academy.welcome_new_player111()'),
                            to_regprocedure('public.academy_reviewer134(text)')] loop
    if fn is not null and exists (
      select from pg_proc where oid=fn and proowner='postgres'::regrole
        and prosrc like '%Grandmaster' || ' Academy%'
    ) then
      definition := pg_get_functiondef(fn);
      execute replace(definition, 'Grandmaster' || ' Academy', 'GM Academy');
    end if;
  end loop;
end $brand$;
commit;
