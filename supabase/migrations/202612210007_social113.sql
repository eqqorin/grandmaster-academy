-- Preserve all existing messages and the single lobby.
alter table academy.dm112 drop constraint dm112_kind_check,
  add constraint dm112_kind_check check(kind in ('text','game','puzzle','position','duel'));
alter table academy.lobby_shares112 drop constraint lobby_shares112_kind_check,
  add constraint lobby_shares112_kind_check check(kind in ('game','puzzle','position'));

create table academy.mutes113(
  owner_id text references academy.players on delete cascade,
  peer text references academy.players on delete cascade,
  primary key(owner_id,peer),check(owner_id<>peer)
);
create index mutes113_by_peer on academy.mutes113(peer);
create table academy.typing113(
  sender text, recipient text, until_at timestamptz not null,
  primary key(sender,recipient),
  foreign key(sender,recipient) references academy.connections(src,dst) on delete cascade,
  foreign key(recipient,sender) references academy.connections(src,dst) on delete cascade
);
create table academy.reactions113(
  actor_id text not null references academy.players on delete cascade,
  dm uuid references academy.dm112 on delete cascade,
  post uuid references academy.lobby_lines96 on delete cascade,
  emoji text not null check(emoji in ('👍','❤️','😂','🔥','♟️')),
  check(num_nonnulls(dm,post)=1),
  unique(dm,actor_id),unique(post,actor_id)
);
create index reactions113_by_actor on academy.reactions113(actor_id);
alter table academy.mutes113 enable row level security;
alter table academy.typing113 enable row level security;
alter table academy.reactions113 enable row level security;
revoke all on academy.mutes113,academy.typing113,academy.reactions113 from public,anon,authenticated;

-- No person or presence lookup is callable directly. Live status always follows
-- the existing mutual / listed preference. Do not disclose a private match.
create function academy.person113(viewer text, subject text, full_card boolean default false)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
  label text; elo int; photo_value jsonb; region_value text;
  mutual boolean; muted boolean; founder boolean; visibility boolean;
  present boolean; activity text; spectator text;
begin
  if subject is null or academy.blocked_pair(viewer,subject) then return null; end if;
  select p.handle,p.rating,exists(select from academy.dashboard_admins a where a.user_id=u.id and lower(p.handle)='eqqo'),
    case when not coalesce(c.held,false) and nullif(c.photo,'') is not null
         then case when full_card then to_jsonb(c.photo) else to_jsonb(c.revision) end end,
    r.code
    into label,elo,founder,photo_value,region_value
    from academy.players p join auth.users u on p.id='u:'||u.id::text
    left join academy.profile_cards c on c.player=p.id
    left join academy.player_regions r on r.user_id=u.id
    where p.id=subject and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
      and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now());
  if label is null then return null; end if;
  mutual:=exists(select from academy.connections a join academy.connections b
    on a.src=b.dst and b.src=a.dst where a.src=viewer and a.dst=subject and not a.blocked and not b.blocked);
  muted:=exists(select from academy.mutes113 where owner_id=viewer and peer=subject);
  select v.listed or mutual or viewer=subject, v.seen>now()-interval '100 seconds' into visibility,present
    from academy.friend_visibility v where v.player=subject;
  if visibility then
    select case when bool_or(not away and seen>now()-interval '65 seconds') then 'online'
                when count(*)>0 then 'away' when present then 'online' end into activity
      from academy.presence where who=subject and seen>now()-interval '90 seconds';
    select encode(sha256(convert_to('spectate-v1:'||g.id::text,'UTF8')),'hex') into spectator
      from academy.games g where g.kind='queue' and g.b is not null and g.result is null
       and subject in(g.w,g.b) and g.seconds<86400
       and g.stamp+(case when cardinality(g.moves)%2=0 then g.white_ms else g.black_ms end)*interval '1 millisecond'>now()
       and not academy.blocked_pair(viewer,g.w) and not academy.blocked_pair(viewer,g.b)
      order by g.stamp desc limit 1;
    if spectator is not null then activity:='playing'; end if;
  end if;
  return jsonb_build_object('handle',label,'friend',mutual,'founder',founder,'muted',muted,
    'avatar',photo_value,'status',activity,'game',spectator,'rating',elo,'region',region_value);
end $$;
revoke all on function academy.person113(text,text,boolean) from public,anon,authenticated;

create function academy.reaction_list113(viewer text,mid uuid,lid uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.emoji),'[]') from (
    select r.emoji,count(*) as n,bool_or(r.actor_id=viewer) as mine
    from academy.reactions113 r
    where (r.dm=mid or r.post=lid)
      and not academy.blocked_pair(viewer,r.actor_id)
      and not exists(select from academy.mutes113 where owner_id=viewer and peer=r.actor_id)
    group by r.emoji
  ) t
$$;
revoke all on function academy.reaction_list113(text,uuid,uuid) from public,anon,authenticated;
