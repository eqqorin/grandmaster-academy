create table academy.rush_bank(
 id text primary key, fen text unique not null, line text[] not null check(cardinality(line)%2=1), rating int not null
);
create table academy.rush_runs(
 id uuid primary key default gen_random_uuid(),
 player text not null references academy.players(id) on delete cascade,
 mode text not null check(mode in ('survival','3','5')),
 started timestamptz not null, deadline timestamptz not null, ended timestamptz,
 touched timestamptz not null, revision int not null default 0,
 score int not null default 0, strikes int not null default 0,
 seen text[] not null default '{}', ply int not null default 0
);
create unique index rush_one_open on academy.rush_runs(player) where ended is null;
create index rush_history on academy.rush_runs(player,started desc);
create index rush_scores on academy.rush_runs(mode,player,score desc) where score>0;
alter table academy.rush_bank enable row level security;
alter table academy.rush_runs enable row level security;
revoke all on academy.rush_bank,academy.rush_runs from public,anon,authenticated;

create function public.rush_play(action text,kind text default null,run_id uuid default null,seq int default null,uci text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me text:='u:'||auth.uid()::text;
 r academy.rush_runs;
 p academy.rush_bank;
 t timestamptz;
 verdict text:='open';
 deal boolean:=false;
begin
 if not exists(select from academy.players a join auth.users u on a.id='u:'||u.id::text
   where a.id=me and a.handle is not null and u.email_confirmed_at is not null for update of a)
 then return '{"error":"Verify your email and set a player name first."}'; end if;
 t:=clock_timestamp();
 select * into r from academy.rush_runs where player=me and ended is null for update;
 if found and t>=r.deadline then
   update academy.rush_runs set ended=deadline where id=r.id;
   r.id:=null;
 end if;
 if r.id is null then
   if action is distinct from 'start' then
     select * into r from academy.rush_runs where player=me and id=run_id;
     if not found then return '{"status":"idle"}'; end if;
     return jsonb_build_object('status','done','mode',r.mode,'score',r.score,'strikes',r.strikes);
   end if;
   if kind is null or kind not in ('survival','3','5') then return '{"error":"Invalid mode"}'; end if;
   if (select count(*) from academy.rush_runs where player=me and started>t-interval '1 minute')>=12
   then return '{"error":"Too many starts. Wait a minute."}'; end if;
   insert into academy.rush_runs(player,mode,started,touched,deadline)
   values(me,kind,t,t,t+case kind when '3' then interval '3 minutes' when '5' then interval '5 minutes' else interval '24 hours' end)
   returning * into r;
   deal:=true;
 elsif action in ('move','finish') then
   if run_id is distinct from r.id or seq is distinct from r.revision then return '{"error":"Run changed. Resume to synchronize."}'; end if;
   if action='finish' then r.ended:=t;
   else
     if t-r.touched<interval '120 milliseconds' then return '{"error":"Too fast. Resume to continue."}'; end if;
     if uci is null or uci !~ '^[a-h][1-8][a-h][1-8][qrbn]?$' then return '{"error":"Invalid move"}'; end if;
     select * into strict p from academy.rush_bank where id=r.seen[cardinality(r.seen)];
     if uci<>p.line[r.ply+1] then
       r.strikes:=r.strikes+1; verdict:='miss'; deal:=true;
       if r.strikes=3 then r.ended:=t; end if;
     elsif r.ply+1=cardinality(p.line) then
       r.score:=r.score+1; verdict:='solved'; deal:=true;
     else r.ply:=r.ply+2; verdict:='reply';
     end if;
     r.revision:=r.revision+1; r.touched:=t;
   end if;
 elsif action is null or action not in ('resume','start') then return '{"error":"Invalid action"}';
 end if;
 if deal and r.ended is null then
   select * into p from (select * from academy.rush_bank where not(id=any(r.seen))
      order by abs(rating-(400+75*r.score)),id limit 8) candidates order by random() limit 1;
   if not found then
     if cardinality(r.seen)=0 then raise exception 'Rush bank unavailable'; end if;
     r.ended:=t;
   else r.seen:=array_append(r.seen,p.id); r.ply:=0;
   end if;
 end if;
 if deal or action in ('move','finish') then
   update academy.rush_runs set ended=r.ended,score=r.score,strikes=r.strikes,seen=r.seen,
     ply=r.ply,revision=r.revision,touched=r.touched where id=r.id;
 end if;
 if r.ended is null then
   select * into strict p from academy.rush_bank where id=r.seen[cardinality(r.seen)];
 end if;
 return jsonb_build_object('id',r.id,'seq',r.revision,'mode',r.mode,'score',r.score,'strikes',r.strikes,
   'status',case when r.ended is null then 'open' else 'done' end,'result',verdict,
   'remaining',ceil(extract(epoch from r.deadline-clock_timestamp())*1000),
   'fen',p.fen,'rating',p.rating,'history',p.line[1:r.ply]);
end $$;
revoke all on function public.rush_play(text,text,uuid,int,text) from public,anon,authenticated;
grant execute on function public.rush_play(text,text,uuid,int,text) to authenticated;

create function public.rush_board(kind text,span text)
returns jsonb language sql stable security definer set search_path='' as $$
 with best as (
 select player,max(score) as score,count(*) as runs from academy.rush_runs
 where mode=kind and least(ended,deadline)<=now()
 and least(ended,deadline)>=case span when 'day' then date_trunc('day',now(),'UTC')
 when 'week' then date_trunc('week',now(),'UTC') when 'all' then '-infinity'::timestamptz end
 group by player having max(score)>0
 ), ranked as (
 select p.handle,c.code,b.score,b.runs,coalesce(b.player='u:'||auth.uid()::text,false) mine,
 rank() over(order by b.score desc) place
 from best b join academy.players p on p.id=b.player
 left join academy.player_regions c on 'u:'||c.user_id::text=b.player where p.handle is not null
 ), visible as (select *,row_number() over(order by place,handle) n from ranked)
 select coalesce(jsonb_agg(to_jsonb(v)-'n' order by n),'[]') from visible v where n<=100 or mine
$$;
revoke all on function public.rush_board(text,text) from public;
grant execute on function public.rush_board(text,text) to anon,authenticated;
