-- v66. Verified identities enter through the existing server-side guest and token checks.
create table academy.connections (
 src text references academy.players(id) on delete cascade,
 dst text references academy.players(id) on delete cascade,
 blocked boolean not null default false, primary key(src,dst), check(src<>dst)
);
create index connection_incoming on academy.connections(dst,src);
create table academy.friend_visibility (
 player text primary key references academy.players(id) on delete cascade,
 seen timestamptz not null default now()
);
create table academy.clubs (
 club_id uuid primary key default gen_random_uuid(),
 name text not null check(name ~ '^[A-Za-z][A-Za-z0-9 ]{2,27}$')
);
create unique index club_name on academy.clubs(lower(name));
create table academy.club_members (
 player text primary key references academy.players(id) on delete cascade,
 team uuid references academy.clubs(club_id) on delete cascade not null
);
create index club_roster on academy.club_members(team);
-- Snapshot club membership when seated. Awards come only from authoritative game results.
create table academy.cup_games (
 match_id uuid references academy.games(id) on delete cascade,
 player text not null references academy.players(id) on delete cascade,
 team uuid not null references academy.clubs(club_id) on delete cascade,
 rival text not null, week_start date not null, points numeric(2,1) check(points in (0,0.5,1)),
 primary key(match_id,player), unique(player,week_start,rival)
);
create index cup_by_week on academy.cup_games(week_start,team);
alter table academy.connections enable row level security;
alter table academy.friend_visibility enable row level security;
alter table academy.clubs enable row level security;
alter table academy.club_members enable row level security;
alter table academy.cup_games enable row level security;
revoke all on academy.connections,academy.friend_visibility,academy.clubs,academy.club_members,academy.cup_games from public,anon,authenticated;

create function academy.blocked_pair(a text,b text) returns boolean language sql stable set search_path='' as $$
 select exists(select from academy.connections where blocked and ((src=a and dst=b) or (src=b and dst=a)))
$$;
revoke all on function academy.blocked_pair(text,text) from public,anon,authenticated;

-- No new private invitations between blocked players. A public pairing can still play without chat.
create function academy.check_private_pair() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' and old.b is not null then return new;end if;
 if new.kind<>'queue' and academy.blocked_pair(new.w,coalesce(new.b,new.reserved)) then raise exception 'Invite unavailable'; end if;
 return new;
end $$;
revoke all on function academy.check_private_pair() from public,anon,authenticated;
create trigger private_pair_check before insert or update of b,reserved on academy.games
 for each row when (new.result is null and (new.reserved is not null or new.b is not null)) execute function academy.check_private_pair();

create function academy.cup_result() returns trigger language plpgsql set search_path='' as $$
declare wk date:=date_trunc('week',now() at time zone 'UTC')::date;
begin
 if new.rated and new.kind='queue' and new.seconds<86400 and academy.clock_pool(new.seconds,new.inc)='Rapid' then
   if old.b is null and new.b is not null and new.result is null then
     insert into academy.cup_games(match_id,player,team,rival,week_start)
     select new.id,c.player,c.team,case when c.player=new.w then new.b else new.w end,wk
     from academy.club_members c where c.player in (new.w,new.b)
       and not exists(select from academy.club_members q where q.team=c.team and q.player<>c.player and q.player in (new.w,new.b))
       and (select count(*) from academy.cup_games x where x.player=c.player and x.week_start=wk)<5
     on conflict do nothing;
   elsif old.result is null and new.result is not null then
     if new.result='cancelled' then delete from academy.cup_games where match_id=new.id;
     else
      update academy.cup_games set points=case when new.result='1/2-1/2' then .5
          when (player=new.w)=(new.result='1-0') then 1 else 0 end
       where match_id=new.id and points is null;
     end if;
   end if;
 end if;
 return new;
end $$;
revoke all on function academy.cup_result() from public,anon,authenticated;
create trigger score_team_cup after update of b,result on academy.games for each row
 when (old.b is distinct from new.b or old.result is distinct from new.result) execute function academy.cup_result();

-- Preserve v65 consent, reporting, ticket and admin logic and exclude blocked matches from messaging.
alter function public.academy_contact(text,text,text,jsonb) set schema academy;
revoke all on function academy.academy_contact(text,text,text,jsonb) from service_role,public,anon,authenticated;
create function public.academy_contact(actor text, network_key text, task text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare gameid uuid;
begin
 if task in ('chat_read','chat_send','chat_accept','chat_ask') then
   gameid:=(payload->>'id')::uuid;
   if task<>'chat_read' then perform pg_advisory_xact_lock(hashtextextended(gameid::text,658)); end if;
   if exists(select from academy.games g where g.id=gameid and actor in(g.w,g.b) and academy.blocked_pair(g.w,g.b))
   then return '{"state":"closed","items":[]}';end if;
 end if;
 return academy.academy_contact(actor,network_key,task,payload);
end $$;
revoke all on function public.academy_contact(text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.academy_contact(text,text,text,jsonb) to service_role;

create function public.academy_social(actor text, task text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me text; target_name text:=trim(payload->>'name'); other text;
 selected uuid; own_club uuid; answer jsonb; report text; line text[]; item record;
 wk date:=date_trunc('week',now() at time zone 'UTC')::date;
begin
 if actor is null or actor !~ '^(u:[0-9a-f-]{36}|g:[a-f0-9]{64})$' then raise exception 'Access denied';end if;
 if task='openings' then
   select array(select jsonb_array_elements_text(payload->'moves')) into line;
   if cardinality(line)>30 or exists(select from unnest(line) m where m is null or m !~ '^[a-h][1-8][a-h][1-8][qrbn]?$') then raise exception 'Invalid move';end if;
   with games as (
    select g.moves,g.result from academy.games g where g.kind='queue' and g.result in ('1-0','0-1','1/2-1/2')
     order by g.stamp desc,g.id desc limit 10000
   ), totals as (
    select moves[cardinality(line)+1] as move, count(*) total, count(*) filter(where result='1-0') w,
     count(*) filter(where result='1/2-1/2') d,count(*) filter(where result='0-1') b from games
     where cardinality(moves)>cardinality(line) and (cardinality(line)=0 or moves[1:cardinality(line)]=line) group by 1
   ) select coalesce(jsonb_agg(to_jsonb(t) order by t.total desc),'[]') into answer from totals t;
   return answer;
 end if;
 select p.handle into me from academy.players p join auth.users u on 'u:'||u.id::text=p.id
 where p.id=actor and u.email_confirmed_at is not null;
 if task='clubs' then
   select team into own_club from academy.club_members where player=actor;
   with totals as (
     select c.club_id,c.name,coalesce(sum(x.points),0) points,count(x.points) games,
       (select count(*) from academy.club_members m where m.team=c.club_id) members
     from academy.clubs c left join academy.cup_games x on x.team=c.club_id and x.week_start=wk
     group by c.club_id
   ), ranked as (
     select name,points,games,members,club_id=own_club mine,case when games>0 then dense_rank() over(order by points desc,(games>0) desc) end as place
     from totals where members>0 or games>0
   ) select jsonb_build_object('week',wk,'me',me,'club',(select name from academy.clubs where club_id=own_club),
     'entries',coalesce((select jsonb_agg(to_jsonb(d) order by place nulls last,name) from
     (select * from ranked where mine or coalesce(strpos(lower(name),lower(target_name)),1)>0 order by mine desc nulls last,place nulls last,name limit 40)d),'[]'::jsonb),
     'roster',coalesce((select jsonb_agg(p.handle order by p.handle) from academy.club_members m join academy.players p on p.id=m.player where team=own_club),'[]'::jsonb),
     'played',(select count(*) from academy.cup_games where player=actor and week_start=wk)) into answer;
   return answer;
 end if;
 if me is null then raise exception 'Choose a player name'; end if;
 if task='ping' then
   update academy.friend_visibility set seen=now() where player=actor and seen<now()-interval '35 seconds';
   return jsonb_build_object('turns',(select count(*) from academy.games a where a.seconds>=86400 and a.b is not null and a.result is null and actor in(a.w,a.b)
    and (a.w=actor)=(cardinality(a.moves)%2=0)),
    'invites',(select count(*) from academy.games where reserved=actor and b is null and result is null and stamp>now()-case when seconds>=86400 then interval '7 days' else interval '30 minutes' end));
 end if;
 if task='friends' then
   with links as (
     select p.handle,coalesce(o.blocked,false) blocked, o.src is not null and not o.blocked following,
      i.src is not null and not i.blocked as follows, i.src is not null and o.src is not null and not o.blocked as friend,
      coalesce(i.src is not null and o.src is not null and not o.blocked and v.seen>now()-interval '100 seconds',false) as online
     from academy.players p left join academy.connections o on o.src=actor and o.dst=p.id
     left join academy.connections i on i.dst=actor and i.src=p.id
     left join academy.friend_visibility v on v.player=p.id
     where (o.src is not null or i.src is not null) and (coalesce(o.blocked,false) or not coalesce(i.blocked,false))
     order by friend desc, blocked desc, following desc, p.handle limit 250
   ) select jsonb_build_object('me',me,'visible',exists(select from academy.friend_visibility where player=actor),
    'reserved',(select p.handle from academy.games g join academy.players p on p.id=g.reserved where g.id=(payload->>'id')::uuid and g.w=actor and g.b is null and g.result is null),
    'items',coalesce(jsonb_agg(to_jsonb(l)),'[]')) into answer from links l;
   return answer;
 end if;
 if not academy.consume('social:'||actor,35,interval '1 minute') then raise exception 'Please try again later';end if;
 if task in ('visible','hidden') then
   if task='visible' then insert into academy.friend_visibility values(actor,now()) on conflict(player) do update set seen=now();
   else delete from academy.friend_visibility where player=actor; end if;
 elsif task in ('join_club','create_club','leave_club') then
   perform pg_advisory_xact_lock(hashtextextended(actor,660));
   if task='leave_club' then delete from academy.club_members where player=actor;
   else
    if exists(select from academy.club_members where player=actor) then raise exception 'Already in a club';end if;
    if task='create_club' then
     if target_name is null or target_name !~ '^[A-Za-z][A-Za-z0-9 ]{2,27}$' then raise exception 'Invalid club name';end if;
     if not academy.consume('club:'||actor,2,interval '1 day') then raise exception 'Please try again later';end if;
     insert into academy.clubs(name) values(target_name) returning club_id into selected;
    else
     select club_id into selected from academy.clubs where lower(name)=lower(target_name) for update;
     if selected is null then raise exception 'Club unavailable';end if;
    end if;
    if (select count(*) from academy.club_members where team=selected)>=50 then raise exception 'Club full';end if;
    insert into academy.club_members values(actor,selected);
   end if;
 elsif task in ('follow','unfollow','block','unblock','report','invite_friend') then
   select id into other from academy.players where lower(handle)=lower(target_name);
   if other is null or other=actor then raise exception 'Player unavailable';end if;
   perform pg_advisory_xact_lock(hashtextextended(least(actor,other)||greatest(actor,other),661));
   if task='follow' then
     if academy.blocked_pair(actor,other) then raise exception 'Player unavailable';end if;
     if (select count(*) from academy.connections where src=actor and not blocked)>=100 then raise exception 'Follow limit reached';end if;
     insert into academy.connections values(actor,other,false) on conflict do nothing;
   elsif task in ('unfollow','unblock') then delete from academy.connections where src=actor and dst=other and blocked=(task='unblock');
   elsif task='block' then
     delete from academy.connections where src=other and dst=actor and not blocked;
     insert into academy.connections values(actor,other,true) on conflict(src,dst) do update set blocked=true;
     for item in select g.id from academy.games g where g.result is null and
      ((g.w=actor and coalesce(g.b,g.reserved)=other) or (g.w=other and coalesce(g.b,g.reserved)=actor)) order by g.id loop
       perform pg_advisory_xact_lock(hashtextextended(item.id::text,658));
       update academy.games set result='cancelled',reason='Cancelled',version=version+1 where id=item.id and result is null and b is null;
       update academy.chat_rooms set closed=true where game=item.id;
       delete from academy.chat_lines where game=item.id;
     end loop;
   elsif task='report' then
     report=trim(regexp_replace(coalesce(payload->>'body',''),'[[:cntrl:]]',' ','g'));
     if length(report) not between 5 and 700 then raise exception 'Invalid message';end if;
     if not academy.consume('player-report:'||actor,5,interval '1 hour') then raise exception 'Please try again later';end if;
     insert into academy.tickets(owner_key,nonce,topic,body)
       values(encode(sha256(convert_to('support-v1:'||actor,'UTF8')),'hex'),(payload->>'nonce')::uuid,'help','Player report · '||target_name||' — '||report)
       on conflict(owner_key,nonce) do nothing;
   elsif task='invite_friend' then
     if (select count(*) from academy.connections where not blocked and ((src=actor and dst=other) or (src=other and dst=actor)))<>2 then raise exception 'Player unavailable';end if;
     perform pg_advisory_xact_lock(918251);
     if exists(select from academy.games where id=(payload->>'id')::uuid and w=actor and seconds<86400)
        and exists(select from academy.games where result is null and seconds<86400 and other in(w,b,reserved))
     then raise exception 'Player unavailable';end if;
     if not academy.consume('friend-invite:'||other,10,interval '1 hour') then raise exception 'Please try again later';end if;
     update academy.games set reserved=other,version=version+1 where id=(payload->>'id')::uuid and w=actor and b is null and kind='friend'
       and reserved is null and result is null and stamp>now()-case when seconds>=86400 then interval '7 days' else interval '30 minutes' end;
     if not found then raise exception 'Invite unavailable';end if;
   end if;
 else raise exception 'Access denied'; end if;
 return '{"ok":true}';
end $$;
revoke all on function public.academy_social(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.academy_social(text,text,jsonb) to service_role;
