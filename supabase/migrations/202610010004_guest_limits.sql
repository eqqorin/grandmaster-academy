create table academy.guest_limits (
 bucket text primary key,
 hits int not null,
 expires_at timestamptz not null
);
alter table academy.guest_limits enable row level security;
revoke all on academy.guest_limits from public,anon,authenticated;
create policy server_only_limits on academy.guest_limits for all to anon,authenticated using(false) with check(false);
create index guest_expiry on academy.guest_limits(expires_at);

create function academy.consume(k text,cap int,ttl interval) returns boolean
language sql set search_path='' as $$
 insert into academy.guest_limits as l values(k,1,now()+ttl)
 on conflict(bucket) do update set
 hits=case when l.expires_at<=now() then 1 else least(cap+1,l.hits+1) end,
 expires_at=case when l.expires_at<=now() then now()+ttl else l.expires_at end
 returning hits<=cap
$$;
revoke execute on function academy.consume(text,int,interval) from public,anon,authenticated;

create function public.guest_budget(network_key text,player_key text,creating boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if network_key !~ '^[0-9a-f]{64}$' or player_key !~ '^[0-9a-f]{64}$' then return false; end if;
 if random()<0.02 then delete from academy.guest_limits where expires_at<now();end if;
 if not academy.consume('requests:'||network_key,360,interval '1 minute') then return false;end if;
 if not academy.consume('seat:'||player_key,120,interval '1 minute') then return false;end if;
 if creating then
  if not academy.consume('new:'||network_key,24,interval '10 minutes') then return false;end if;
  if not academy.consume('games:'||player_key,10,interval '10 minutes') then return false;end if;
  if not academy.consume('all-games',500,interval '1 day') then return false;end if;
 end if;
 return true;
end $$;
revoke execute on function public.guest_budget(text,text,boolean) from public,anon,authenticated;
grant execute on function public.guest_budget(text,text,boolean) to service_role;
