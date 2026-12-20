-- Only a completed, verified player profile uses a registration slot.
-- A deleted account leaves an anonymous, retired slot. No title is recycled.
create table academy.early_members (
  slot smallint primary key check (slot between 1 and 1000),
  player text unique references academy.players(id) on delete set null,
  title text generated always as (case when slot <= 100 then 'founder'
    when slot <= 500 then 'pioneer' else 'generation' end) stored
);
alter table academy.early_members enable row level security;
revoke all on table academy.early_members from public,anon,authenticated,service_role;
create policy private_titles on academy.early_members for all to anon,authenticated
  using (false) with check (false);

-- The migration transaction blocks new player inserts until trigger and backfill agree.
lock table academy.players in share row exclusive mode;
insert into academy.early_members(slot,player)
select row_number() over (order by p.created_at,p.id), p.id
from academy.players p join auth.users u on p.id='u:'||u.id::text
where p.handle is not null and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
order by p.created_at,p.id limit 1000;

create function academy.award_early_title() returns trigger
language plpgsql security invoker set search_path='' as $$
declare next_slot integer;
begin
  if new.handle is null or left(new.id,2)<>'u:' or
     exists(select from academy.early_members where slot=1000) then return new; end if;
  if not exists(select from auth.users where id=substring(new.id from 3)::uuid
    and email_confirmed_at is not null and not coalesce(is_anonymous,false)) then return new; end if;
  -- Existing registration runs as the private table owner. Serialize only the
  -- first 1,000 awards, including retries. Rollbacks do not consume a number.
  perform pg_advisory_xact_lock(86100,1000);
  select coalesce(max(slot),0)+1 into next_slot from academy.early_members;
  if next_slot<=1000 then
    insert into academy.early_members(slot,player) values(next_slot,new.id)
    on conflict (player) do nothing;
  end if;
  return new;
end $$;
revoke all on function academy.award_early_title() from public,anon,authenticated,service_role;
create trigger grant_early_title after insert on academy.players
for each row execute function academy.award_early_title();

-- Extend the existing, member-only card result without changing validation,
-- moderation or write permissions. Never accept a milestone from the client.
do $migration$
declare
  source text:=pg_get_functiondef('public.academy_card(text,text,text,text,text,text,integer)'::regprocedure);
  marker text:=$m$'name',subject.handle,'mine',actor=subject.id$m$;
begin
  if strpos(source,marker)=0 then raise exception 'Unexpected profile card definition'; end if;
  execute replace(source,marker,marker||$m$,
   'earlyTitle',(select title from academy.early_members where player=subject.id)$m$);
end $migration$;
