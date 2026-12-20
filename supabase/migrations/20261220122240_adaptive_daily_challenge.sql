-- The original live index is already case-insensitive. Cover fresh installs too.
create unique index if not exists unique_handle on academy.players(lower(handle));
create function academy.keep_username() returns trigger language plpgsql set search_path='' as $$
begin
 if new.handle is distinct from old.handle then
   raise exception 'Usernames are permanent';
 end if;
 return new;
end $$;
revoke all on function academy.keep_username() from public,anon,authenticated;
create trigger permanent_username before update of handle on academy.players
 for each row execute function academy.keep_username();

-- One current assignment per player. Only the verified path leaves the server.
create table academy.challenge_progress (
 player text primary key references academy.players(id) on delete cascade,
 elo integer not null, solved integer not null default 0, clean integer not null default 0,
 streak integer not null default 0, last_win date,
 day date, ordinal integer not null default 0, ticket uuid, seq integer not null default 0,
 puzzle text references academy.rush_bank(id), recent text[] not null default '{}',
 path text[] not null default '{}', attempts integer not null default 0,
 assisted boolean not null default false, done boolean not null default false, earned integer not null default 0
);
create table academy.profile_cards (
 player text primary key references academy.players(id) on delete cascade,
 bio text not null default '' check(char_length(bio)<=240),
 photo text not null default '' check(octet_length(photo)<=32768),
 font text not null default 'classic', badge text not null default '',
 revision integer not null default 0, held boolean not null default false
);
alter table academy.challenge_progress enable row level security;
alter table academy.profile_cards enable row level security;
revoke all on academy.challenge_progress,academy.profile_cards from public,anon,authenticated;
create policy private_challenges on academy.challenge_progress for all to anon,authenticated using(false) with check(false);
create policy private_cards on academy.profile_cards for all to anon,authenticated using(false) with check(false);

create function public.academy_challenge(
 action text default 'open', run_id uuid default null, revision integer default null, move_uci text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor text:='u:'||auth.uid()::text;
 r academy.challenge_progress;
 p academy.rush_bank;
 today date;
 ply integer;
 verdict text:='open';
 hint text;
 -- Additional checkmates independently enumerated with chess.js at the terminal ply.
 mates constant jsonb:='{"001KR":["d1d8"],"00EWi":["h6h5"],"00KYU":["f5g7"],"00LRq":["e8b8","a7b8n","a7b8b","a7b8r"],"00Lvv":["e8d8"],"00Mgf":["d8h8"],"00NEO":["b7g7"],"00OCQ":["e4b1"],"00Pr6":["e8f8"],"00Rk3":["a1e1"],"00TRo":["e8f8"],"00Vdx":["g2g3","g2g5","g2g6","g2g7","g2g8"],"00fxc":["e3h3"],"00j3i":["f8f1"],"00ueM":["g7g8r"],"011GG":["b2d2","b2e2","b2f2","b2g2"],"012tD":["c2d1r"],"01FU2":["h6f8"],"01Kz0":["f8f1"],"01aP5":["e8g8"],"01lcr":["d3e2"],"01rQs":["e8h8"],"02ZzV":["d4b5"],"02fS6":["c5b4"],"02yab":["e3f2"],"034yb":["f6h8"],"079Gp":["f8f1"],"0ISe9":["b5c3"]}'::jsonb;
begin
 if (public.academy_membership()->>'handle') is null then raise exception 'Sign in';end if;
 if action is null or action not in ('open','move','hint','reveal','next') then raise exception 'Bad action';end if;
 if not academy.consume('challenge:'||actor,100,interval '1 minute') then return '{"error":"limit"}';end if;
 insert into academy.challenge_progress(player,elo)
   select id,rating from academy.players where id=actor on conflict do nothing;
 select * into strict r from academy.challenge_progress where player=actor for update;
 today:=(clock_timestamp() at time zone 'UTC')::date;
 if r.day is distinct from today or
    (action='next' and r.ticket=run_id and r.seq=revision and r.done) then
   if r.day is distinct from today then
     r.ordinal:=0;
     if r.last_win<today-1 then r.streak:=0;end if;
     if action<>'open' then verdict:='refresh';end if;
   end if;
   -- Random draw from the nearest available ratings, excluding 48 recent boards.
   select * into strict p from (
     select b.* from academy.rush_bank b where not(b.id=any(r.recent))
     order by abs(b.rating-r.elo), b.id limit 32
   ) eligible order by random() limit 1;
   r.recent:=array_prepend(p.id,r.recent[1:47]);
   r.puzzle:=p.id; r.day:=today; r.ordinal:=r.ordinal+1;
   r.ticket:=gen_random_uuid(); r.seq:=0; r.path:='{}'; r.attempts:=0;
   r.assisted:=false; r.done:=false; r.earned:=0;
 else
   select * into strict p from academy.rush_bank where id=r.puzzle;
   if action='open' then
     null;
   elsif r.ticket is distinct from run_id or r.seq is distinct from revision or r.done or action='next' then
     verdict:='refresh';
   else
     r.seq:=r.seq+1;
     ply:=cardinality(r.path)+1;
     if action='hint' then
       r.assisted:=true; hint:=left(p.line[ply],2); verdict:='hint';
     elsif action='reveal' then
       r.assisted:=true; r.done:=true; r.path:=p.line; verdict:='solution';
     elsif move_uci=p.line[ply] or (ply=cardinality(p.line) and (mates->p.id) ? move_uci) then
       r.path:=array_append(r.path,move_uci);
       if ply<cardinality(p.line) then
         r.path:=array_append(r.path,p.line[ply+1]); verdict:='continue';
       else
         r.done:=true; verdict:='solved';
         if not r.assisted then
           r.earned:=least(greatest(0,3049-r.elo),
             greatest(1,round(32.0/(1+power(10.0,(r.elo-p.rating)/400.0))/(1+least(4,r.attempts)))::int));
           r.elo:=r.elo+r.earned;
           r.solved:=r.solved+1;
           if r.attempts=0 then r.clean:=r.clean+1;end if;
           if r.last_win is distinct from today then
             r.streak:=case when r.last_win=today-1 then r.streak+1 else 1 end;
             r.last_win:=today;
           end if;
         end if;
       end if;
     else
       r.attempts:=r.attempts+1; verdict:='miss';
     end if;
   end if;
 end if;
 update academy.challenge_progress set
     elo=r.elo,solved=r.solved,clean=r.clean,streak=r.streak,last_win=r.last_win,
     day=r.day,ordinal=r.ordinal,ticket=r.ticket,seq=r.seq,puzzle=r.puzzle,recent=r.recent,
     path=r.path,attempts=r.attempts,assisted=r.assisted,done=r.done,earned=r.earned
     where player=actor and (ticket is distinct from r.ticket or seq<>r.seq);
 return jsonb_build_object('id',p.id,'fen',p.fen,'difficulty',p.rating,'rating',r.elo,
   'day',r.day,'ordinal',r.ordinal,'ticket',r.ticket,'seq',r.seq,'path',r.path,
   'attempts',r.attempts,'assisted',r.assisted,'done',r.done,'earned',r.earned,
   'solved',r.solved,'clean',r.clean,'streak',r.streak,'verdict',verdict,'hint',hint);
end $$;
revoke all on function public.academy_challenge(text,uuid,integer,text) from public,anon,authenticated;
grant execute on function public.academy_challenge(text,uuid,integer,text) to authenticated;

-- No free-form titles or URLs. Earned choices come from server-verified clean solves.
create function public.academy_card(
 action text default 'get', username text default null, about text default '',
 picture text default '', face text default 'classic', title_key text default '', expected integer default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor text:='u:'||auth.uid()::text;
 subject academy.players;
 card academy.profile_cards;
 moderator boolean;
 wins integer;
 img bytea;
begin
 if (public.academy_membership()->>'handle') is null then raise exception 'Sign in';end if;
 if action is null or action not in ('get','save','hold','release') then raise exception 'Bad action';end if;
 if not academy.consume('card:'||actor,60,interval '1 minute') then return '{"error":"limit"}';end if;
 select * into strict subject from academy.players where
   case when username is null then id=actor else lower(handle)=lower(username) end and left(id,2)='u:';
 select exists(select from academy.dashboard_admins where user_id=auth.uid()) into moderator;
 select coalesce((select clean from academy.challenge_progress where player=subject.id),0) into wins;
 if action='save' then
   if actor<>subject.id or username is not null then raise exception 'Owner only';end if;
   if not academy.consume('edit:'||actor,10,interval '1 minute') then return '{"error":"limit"}';end if;
   if face is null or title_key is null or wins <
      (case face when 'classic' then 0 when 'book' then 0 when 'mono' then 1 when 'rounded' then 10 when 'display' then 30 else 2147483647 end)
      or wins <
      (case title_key when '' then 0 when 'scout' then 1 when 'tactician' then 10 when 'master' then 30 when 'grandmaster' then 100 else 2147483647 end)
      then raise exception 'Unavailable reward';end if;
   if about is null or char_length(about)>240 or picture is null or octet_length(picture)>32768
      or about ~ U&'[\202A-\202E\2066-\2069]' then raise exception 'Invalid profile';end if;
   if picture<>'' then
     if picture !~ '^[A-Za-z0-9+/]+={0,2}$' then raise exception 'Bad encoding';end if;
     img:=decode(picture,'base64');
     -- Only small baseline JPEG thumbnails. Check SOI, SOF0, 8-bit 160x160 and EOI.
     if octet_length(img)<150 or substring(img from 1 for 3)<>decode('ffd8ff','hex')
       or position(decode('ffc000110800a000a003','hex') in substring(img from 1 for 1024))=0
       or substring(img from octet_length(img)-1)<>decode('ffd9','hex') then raise exception 'Bad picture';end if;
   end if;
   insert into academy.profile_cards(player) values(actor) on conflict do nothing;
   update academy.profile_cards set bio=btrim(about),photo=picture,font=face,badge=title_key,revision=revision+1
     where player=actor and not held and revision=expected;
   if not found then return '{"error":"conflict"}';end if;
 elsif action in ('hold','release') then
   if not moderator or actor=subject.id then raise exception 'Moderator only';end if;
   insert into academy.profile_cards(player,held,revision) values(subject.id,action='hold',1)
    on conflict(player) do update set held=excluded.held,bio='',photo='',revision=academy.profile_cards.revision+1;
 end if;
 select * into card from academy.profile_cards where player=subject.id;
 return jsonb_build_object('name',subject.handle,'mine',actor=subject.id,'moderator',moderator,
   'bio',coalesce(card.bio,''),'photo',coalesce(card.photo,''),'font',coalesce(card.font,'classic'),
   'badge',coalesce(card.badge,''),'clean',case when actor=subject.id then wins end,
   'held',coalesce(card.held,false),'revision',coalesce(card.revision,0));
end $$;
revoke all on function public.academy_card(text,text,text,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.academy_card(text,text,text,text,text,text,integer) to authenticated;
