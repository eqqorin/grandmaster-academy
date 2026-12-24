-- v265. Private, weekly, opt-in practice. Apply in one transaction.
-- Only a current board is returned by the RPC. The browser never receives
-- the private pool, its permutation, or any expected answer.
create table gma_next.league_pool265(
 id int generated always as identity primary key, slot int not null,
 prompt text not null, fen text unique not null, answer text not null,
 served date, unique(served,slot)
);
create table gma_next.league_entries265(
 week date not null, pupil uuid references auth.users(id) on delete cascade,
 alias text not null default ('Knight '||upper(left(replace(gen_random_uuid()::text,'-',''),12))),
 sharing boolean not null default false,
 attempts int not null default 0 check(attempts between 0 and 5),
 score int not null default 0 check(score between 0 and attempts),
 primary key(week,pupil),unique(week,alias)
);
alter table gma_next.league_pool265 enable row level security;
alter table gma_next.league_entries265 enable row level security;
revoke all on gma_next.league_pool265,gma_next.league_entries265 from public,anon,authenticated,service_role;

-- Each geometry is exhaustively checked in tests/league265.mjs. Vary the
-- active piece, pawn placement, files and attacking color. Never reuse a FEN.
do $build$
declare
 templates jsonb:=$boards$[["Find mate in one.","Kg1 kg8 pf7 pg7 ph7","R","a1 b2 c3 d1 e2 a5 d5 c5","a8 b8 c8 d8 e8 a8 d8 c8","f2 g2 h2 f3 g3 h3","f4 g4 h4 f5 g5 h5"],["Fork the king and queen with your knight.","Ka1 kh8 qd8","N","d6 e5 g5 h6","f7 f7 f7 f7","a2 b2 c2 d2 e2 f2 g2 h2","a4 b4 c4 d4 e4 f4 g4 h4"],["Take the loose rook with your bishop.","Kh1 kh8","B","a3 b3 b4 c4 g3 g4 h3","e7 f7 e7 f7 c7 d7 d7","a2 b2 c2 d2 e2 f2 g2 h2","a5 b5 g5 h5 a6 b6 g6 h6"],["Find mate in one.","Kf6 kh8","Q","a7 b7 c7 d7 e7 f7 g1 g2 g3 g4 g5 g6","g7 g7 g7 g7 g7 g7 g7 g7 g7 g7 g7 g7","a2 b2 c2 d2 e2 f2","a4 b4 c4 d4 e4 f4"],["Use your knight to prevent mate on the next move.","Kg1 Pf2 Pg2 Ph2 ka8 re8","N","a1 b1 d1 d8 f7 f8 g8 h1 h4 h5","c2 d2 e3 e6 e5 e6 e7 g3 f3 g3","a2 b2 a3 b3 a4 b4","a7 b7 a6 b6 a5 b5"]]$boards$;
 t jsonb; i int; s int; w text; b text; src text[]; dst text[]; unit text; pieces jsonb;
 grid text; flip int; mapping text; files text; ranks text; code text; r int; c int;
begin
 for s in 1..5 loop
  t:=templates->(s-1);src:=string_to_array(t->>3,' ');dst:=string_to_array(t->>4,' ');
  for i in 1..cardinality(src) loop
   foreach w in array string_to_array(t->>5,' ') loop
    foreach b in array string_to_array(t->>6,' ') loop
     pieces:=jsonb_build_object(src[i],t->>2,w,'P',b,'p');
     if s=3 then pieces:=pieces||jsonb_build_object(dst[i],'r');end if;
     foreach unit in array string_to_array(t->>1,' ') loop
      pieces:=pieces||jsonb_build_object(substr(unit,2),left(unit,1));
     end loop;
     for flip in 0..3 loop
      files:=case when flip%2=0 then 'abcdefgh' else 'hgfedcba' end;
      ranks:=case when flip<2 then '12345678' else '87654321' end;
      mapping:=files||ranks;
      grid:='';
      for r in reverse 8..1 loop
       if r<8 then grid:=grid||'/'; end if;
       for c in 1..8 loop
        code:=coalesce(pieces->>(substr(files,c,1)||substr(ranks,r,1)),'.');
        grid:=grid||case when flip<2 then code else translate(code,'KQRBNPkqrbnp','kqrbnpKQRBNP') end;
       end loop;
      end loop;
      for c in reverse 8..1 loop grid:=replace(grid,repeat('.',c),c::text);end loop;
      insert into gma_next.league_pool265(slot,prompt,fen,answer)
       values(s,t->>0,grid||case when flip<2 then ' w' else ' b' end||' - - 0 1',
        translate(src[i]||dst[i],'abcdefgh12345678',mapping));
     end loop;
    end loop;
   end loop;
  end loop;
 end loop;
end $build$;

create function public.academy_league265(op text,args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $rpc$
declare
 me uuid:=auth.uid(); wk date:=date_trunc('week',statement_timestamp() at time zone 'UTC')::date;
 permitted boolean; live boolean; e gma_next.league_entries265; board gma_next.league_pool265;
 answer_ok boolean; merged jsonb; leaders jsonb; personal bigint; i int;
begin
 if me is null or not gma_access.valid_user() or args->>'owner' is distinct from me::text then raise exception 'Sign in again';end if;
 if op is null or op not in ('read','join','withdraw','play') or (op<>'read' and args->>'week' is distinct from wk::text)
 then raise exception 'Refresh this week';end if;
 if op='withdraw' then
  update gma_next.league_entries265 set sharing=false where week=wk and pupil=me;
 end if;
 permitted:=coalesce(gma_next.adult265(me),false);
 select exists(select from academy.games where result is null and b is not null and coalesce(seconds,0)<86400 and 'u:'||me::text in (w,b)) into live;
 merged:=jsonb_build_object('week',wk,'eligible',permitted,'live',live);
 if live then return merged;end if;
 if not permitted then
  update gma_next.league_entries265 set sharing=false where week=wk and pupil=me and sharing;
 end if;
 if op='join' then
  -- The first join creates one immutable draw for the entire UTC week.
  perform pg_advisory_xact_lock(265,wk-date '2026-01-01');
  for i in 1..5 loop
   if not exists(select from gma_next.league_pool265 where served=wk and slot=i) then
    update gma_next.league_pool265 set served=wk where id=(
      select id from gma_next.league_pool265 where slot=i and served is null order by random() limit 1);
    if not found then raise exception 'Season complete';end if;
   end if;
  end loop;
  insert into gma_next.league_entries265 as a(week,pupil,sharing) values(wk,me,permitted and coalesce(args->'share'='true'::jsonb,false))
    on conflict(week,pupil) do update set sharing=excluded.sharing where a.attempts=0;
 end if;
 select * into e from gma_next.league_entries265 where week=wk and pupil=me for update;
 if not found then return merged||jsonb_build_object('joined',false);end if;
 if op='play' then
  if e.attempts>=5 or args->>'step' is distinct from (e.attempts+1)::text
    or coalesce(args->>'move','') !~ '^[a-h][1-8][a-h][1-8][qrbn]?$' then raise exception 'Refresh the board';end if;
  select * into strict board from gma_next.league_pool265 where served=wk and slot=e.attempts+1;
  answer_ok:=(args->>'move')=board.answer;
  update gma_next.league_entries265 set attempts=attempts+1,score=score+answer_ok::int
   where week=wk and pupil=me returning * into e;
  merged:=merged||jsonb_build_object('correct',answer_ok);
 end if;
 merged:=merged||jsonb_build_object('joined',true,'attempts',e.attempts,'score',e.score,'sharing',e.sharing);
 if e.sharing then merged:=merged||jsonb_build_object('alias',e.alias);end if;
 if e.attempts<5 then
  select * into strict board from gma_next.league_pool265 where served=wk and slot=e.attempts+1;
  return merged||jsonb_build_object('fen',board.fen,'prompt',board.prompt);
 end if;
 if not e.sharing then return merged;end if;
 with standings as (
   select a.pupil,a.alias,a.score,rank() over(order by a.score desc) as score_rank,
          row_number() over(order by a.score desc,a.alias) as ordinal,count(*) over() as n
   from gma_next.league_entries265 a
   join auth.users u on u.id=a.pupil
   where a.week=wk and a.sharing and a.attempts=5 and gma_next.adult265(a.pupil)
    and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 )
 select jsonb_agg(jsonb_build_object('alias',alias,'score',score,'rank',score_rank) order by ordinal),
   max(score_rank) filter(where pupil=me)
 into leaders,personal from standings where n>=10 and (ordinal<=30 or pupil=me);
 return merged||jsonb_build_object('leaders',coalesce(leaders,'[]'::jsonb),'rank',personal);
end $rpc$;
revoke all on function public.academy_league265(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.academy_league265(text,jsonb) to authenticated;
