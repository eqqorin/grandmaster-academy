-- Links are opaque identifiers. Neither inviting nor claiming changes the social
-- graph, sends a message, or gives anyone access to another account's details.
create table academy.referral_codes115 (
  player text primary key references academy.players(id) on delete cascade,
  code text unique not null default upper(left(replace(gen_random_uuid()::text,'-',''),12)),
  issued_at timestamptz not null default clock_timestamp(),
  check (code ~ '^[0-9A-F]{12}$')
);
create table academy.referrals115 (
  invitee text primary key references academy.players(id) on delete cascade,
  -- Remember a used claim even if the inviter subsequently closes the account.
  inviter text references academy.players(id) on delete set null,
  claimed_at timestamptz not null default clock_timestamp(),
  already_open uuid[] not null default '{}',
  check (invitee<>inviter)
);
create index referral_inviter115 on academy.referrals115(inviter);
alter table academy.referral_codes115 enable row level security;
alter table academy.referrals115 enable row level security;
revoke all on academy.referral_codes115, academy.referrals115 from public, anon, authenticated;

-- Query the indexed public game archive, without adding work or failure modes to
-- the game loop. Only server-recorded public matchmaking results qualify.
create function academy.qualified115(r academy.referrals115) returns boolean
language sql stable security invoker set search_path='' as $$
  select (r).inviter is not null and exists(
    select from auth.users u
    where u.id=substr((r).invitee,3)::uuid and u.email_confirmed_at is not null
      and not coalesce(u.is_anonymous,false) and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=now())
  ) and exists(
    select from academy.games g
    join academy.players p on p.id=case when g.w=(r).invitee then g.b else g.w end
    join auth.users opponent on opponent.id=
      case when left(p.id,2)='u:' then substr(p.id,3)::uuid end
    where (r).invitee in (g.w,g.b) and g.w<>g.b and p.id<>(r).inviter
      and g.kind='queue' and g.result in ('1-0','0-1','1/2-1/2')
      and g.stamp>(r).claimed_at and g.id<>all((r).already_open)
      and p.handle is not null and opponent.email_confirmed_at is not null
      and not coalesce(opponent.is_anonymous,false) and opponent.deleted_at is null
      and (opponent.banned_until is null or opponent.banned_until<=now())
      and (cardinality(g.moves)>=10 or (
        g.reason='Checkmate' and cardinality(g.moves)>=4
        and g.result=case when cardinality(g.moves)%2=1 then '1-0' else '0-1' end))
  )
$$;
revoke all on function academy.qualified115(academy.referrals115) from public, anon, authenticated;
create function academy.referral_count115(player_id text) returns integer
language sql stable security invoker set search_path='' as $$
  select count(*)::int from academy.referrals115 r
  where r.inviter=player_id and academy.qualified115(r)
$$;
revoke all on function academy.referral_count115(text) from public, anon, authenticated;

create function academy.referral115(op text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid();
  actor text:='u:'||uid::text;
  joined timestamptz;
  within_window boolean;
  accepted boolean;
  earned boolean;
  token text;
  referrer text;
  mine text;
  total int;
  credited int;
begin
  select u.created_at into joined from auth.users u join academy.players p on p.id=actor
    where u.id=uid and u.email_confirmed_at is not null and p.handle is not null
      and u.deleted_at is null and not coalesce(u.is_anonymous,false)
      and (u.banned_until is null or u.banned_until<=now());
  if joined is null then raise exception 'Sign in required'; end if;
  if op is null or op not in ('claim','status') or jsonb_typeof(payload) is distinct from 'object'
    or octet_length(payload::text)>256 then return '{"error":"invalid"}'; end if;
  if not academy.consume('referral115:'||actor,40,interval '1 minute') then return '{"error":"slow"}'; end if;
  within_window:=joined>clock_timestamp()-interval '24 hours';
  if op='claim' then
    token:=upper(btrim(payload->>'code'));
    if token is null or token !~ '^[0-9A-F]{12}$' then return '{"error":"invalid"}'; end if;
    if not within_window then return '{"error":"unavailable"}'; end if;
    if not academy.consume('claim115:'||actor,8,interval '1 hour') then return '{"error":"slow"}'; end if;
    -- Both the inviter's account and this specific code must predate signup.
    -- A single code cannot retrospectively recruit existing accounts.
    select c.player into referrer from academy.referral_codes115 c
      join auth.users u on u.id=substr(c.player,3)::uuid
      where c.code=token and c.issued_at<=joined and c.player<>actor
        and u.created_at<joined and u.email_confirmed_at is not null and u.deleted_at is null
        and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())
        and not academy.blocked_pair(actor,c.player);
    if referrer is null then return '{"error":"unavailable"}'; end if;
    -- Do not credit games already in progress or invitations already accepted.
    -- PK on invitee serializes competing codes, including cross-tab retries.
    insert into academy.referrals115(invitee,inviter,already_open)
      values(actor,referrer,array(select g.id from academy.games g
        where g.kind='queue' and g.result is null and actor in(g.w,g.b)))
      on conflict(invitee) do nothing;
    if not exists(select from academy.referrals115 r where r.invitee=actor and r.inviter=referrer)
      then return '{"error":"unavailable"}'; end if;
  end if;

  select c.code into mine from academy.referral_codes115 c where c.player=actor;
  if mine is null then
    insert into academy.referral_codes115(player) values(actor) on conflict(player) do nothing;
    select c.code into mine from academy.referral_codes115 c where c.player=actor;
  end if;
  select academy.qualified115(r) into earned from academy.referrals115 r where r.invitee=actor;
  accepted:=found;
  select count(*)::int into total from academy.referrals115 r where r.inviter=actor;
  credited:=academy.referral_count115(actor);
  return jsonb_build_object('code',mine,'qualified',credited,'pending',greatest(0,total-credited),
    'canClaim',within_window and not accepted,'claimed',accepted,'credited',coalesce(earned,false));
end $$;
revoke all on function academy.referral115(text,jsonb) from public,anon;
grant execute on function academy.referral115(text,jsonb) to authenticated;
create function public.academy_referral115(op text,payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select academy.referral115(op,payload)$$;
revoke all on function public.academy_referral115(text,jsonb) from public,anon;
grant execute on function public.academy_referral115(text,jsonb) to authenticated;
