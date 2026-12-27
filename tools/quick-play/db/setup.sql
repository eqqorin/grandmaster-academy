-- Install once in a Supabase staging database using an administrative connection.
-- gma_quick is an unexposed service schema. The application login is provisioned separately.
begin;
create role gma_quick_service nologin noinherit;
create schema gma_quick;
revoke all on schema gma_quick from public, anon, authenticated;
create table gma_quick.guests (
 id uuid primary key, proof text unique not null,
 expires timestamptz not null default now()+interval '7 days',
 ratings jsonb not null default '{"10+0":1000,"15+10":1000,"5+3":1000}',
 medals text[] not null default '{}', games integer not null default 0,
 owner_id uuid references auth.users(id) on delete cascade, claimed timestamptz,
 check ((owner_id is null)=(claimed is null))
);
create index guest_expiry on gma_quick.guests(expires) where owner_id is null;
create index guest_owner on gma_quick.guests(owner_id) where owner_id is not null;
create table gma_quick.history (
 guest_id uuid not null references gma_quick.guests(id) on delete cascade,
 game_id uuid not null, ended bigint not null, entry jsonb not null,
 primary key(guest_id,game_id)
);
create index latest_games on gma_quick.history(guest_id,ended desc);
create table gma_quick.active (
 game_id uuid primary key,
 white_id uuid not null references gma_quick.guests(id) on delete cascade,
 black_id uuid not null references gma_quick.guests(id) on delete cascade,
 game jsonb not null, check (white_id<>black_id)
);
create unique index active_white on gma_quick.active(white_id);
create unique index active_black on gma_quick.active(black_id);
-- One writer process holds a dedicated Postgres advisory lock for this pool.
alter table gma_quick.guests enable row level security;
alter table gma_quick.history enable row level security;
alter table gma_quick.active enable row level security;
create policy service_guests on gma_quick.guests for all to gma_quick_service using(true) with check(true);
create policy service_history on gma_quick.history for all to gma_quick_service using(true) with check(true);
create policy service_active on gma_quick.active for all to gma_quick_service using(true) with check(true);
revoke all on all tables in schema gma_quick from public,anon,authenticated;
grant usage on schema gma_quick to gma_quick_service;
grant select,insert,update,delete on all tables in schema gma_quick to gma_quick_service;
commit;
