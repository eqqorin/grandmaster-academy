-- Accept every verified immediate alternate checkmate, not merely the published solution.
-- The private lookup is bound to the exact FEN and solution to prevent stale permits.
-- Preserve all existing run history, scores, player records and role grants.
create table academy.rush_alt_mates183 (
 puzzle_id text not null references academy.rush_bank(id) on delete cascade,
 ply integer not null check(ply>=0 and ply%2=0),
 move_uci text not null check(move_uci ~ '^[a-h][1-8][a-h][1-8][qrbn]?$'),
 root_fen text not null,
 solution text[] not null,
 primary key(puzzle_id,ply,move_uci)
);
alter table academy.rush_alt_mates183 enable row level security;
revoke all on academy.rush_alt_mates183 from public,anon,authenticated;
with verified(puzzle_id,ply,move_uci,root_fen,solution) as (values
 ('001KR',0,'d1d8','6k1/p1p3pp/4N3/1p6/2q1r1n1/2B5/PP4PP/3R1R1K w - - 0 29',ARRAY['f1f8']),
 ('00EWi',0,'h6h5','8/8/5pkp/1RP5/1P3PKP/r7/8/8 b - - 0 48',ARRAY['f6f5']),
 ('00KYU',2,'f5g7','3r1k2/p2n3p/1p2Bpp1/2r2N2/4q3/6QP/P5P1/5R1K w - - 2 41',ARRAY['g3d6','f8e8','d6e7']),
 ('00LRq',6,'e8b8','1k6/1p1q2r1/P2p3p/1NpPpn1Q/5b2/2P5/1P2B1P1/R6K w - - 4 29',ARRAY['a6a7','b8a8','b5c7','d7c7','h5e8','c7b8','a7b8q']),
 ('00LRq',6,'a7b8n','1k6/1p1q2r1/P2p3p/1NpPpn1Q/5b2/2P5/1P2B1P1/R6K w - - 4 29',ARRAY['a6a7','b8a8','b5c7','d7c7','h5e8','c7b8','a7b8q']),
 ('00LRq',6,'a7b8b','1k6/1p1q2r1/P2p3p/1NpPpn1Q/5b2/2P5/1P2B1P1/R6K w - - 4 29',ARRAY['a6a7','b8a8','b5c7','d7c7','h5e8','c7b8','a7b8q']),
 ('00LRq',6,'a7b8r','1k6/1p1q2r1/P2p3p/1NpPpn1Q/5b2/2P5/1P2B1P1/R6K w - - 4 29',ARRAY['a6a7','b8a8','b5c7','d7c7','h5e8','c7b8','a7b8q']),
 ('00Lvv',2,'e8d8','2k2br1/1pprn3/p4p2/4p2Q/4P2P/2N1q3/PP4PK/3R4 w - - 0 23',ARRAY['h5e8','d7d8','d1d8']),
 ('00Mgf',2,'d8h8','2RQ4/p4pp1/4p1kp/8/6PP/4qPK1/1r6/8 w - - 0 36',ARRAY['h4h5','g6h7','d8g8']),
 ('00NEO',2,'b7g7','4qr2/pR4pk/2b2p1p/4pPP1/3bB3/3P3Q/P1r4P/4BR1K w - - 1 25',ARRAY['h3h6','h7g8','h6g7']),
 ('00OCQ',2,'e4b1','1rr3k1/5p1p/p5pQ/4p3/4q3/B1P1P3/PP1R1PPP/2KR4 b - - 0 27',ARRAY['c8c3','b2c3','b8b1']),
 ('00Pr6',4,'e8f8','r1b2rk1/p4ppp/2p5/6q1/6P1/3p1Q1P/PPP5/1K2RR2 w - - 0 18',ARRAY['f3f7','f8f7','e1e8','f7f8','f1f8']),
 ('00Rk3',2,'a1e1','8/1p2rppk/5q1p/Q4R2/2P5/PP5P/5PP1/5K2 b - - 0 32',ARRAY['f6a1','a5e1','e7e1']),
 ('00TRo',2,'e8f8','7k/2r3p1/1p2p2b/3p2NQ/1q1P4/1p6/5R2/6K1 w - - 2 39',ARRAY['h5e8','b4f8','f2f8']),
 ('00Vdx',2,'g2g3','2k3rB/ppp2p1p/2np4/8/4P3/2NB1b2/PPP2PPP/R4RK1 b - - 0 13',ARRAY['g8g2','g1h1','g2g4']),
 ('00Vdx',2,'g2g5','2k3rB/ppp2p1p/2np4/8/4P3/2NB1b2/PPP2PPP/R4RK1 b - - 0 13',ARRAY['g8g2','g1h1','g2g4']),
 ('00Vdx',2,'g2g6','2k3rB/ppp2p1p/2np4/8/4P3/2NB1b2/PPP2PPP/R4RK1 b - - 0 13',ARRAY['g8g2','g1h1','g2g4']),
 ('00Vdx',2,'g2g7','2k3rB/ppp2p1p/2np4/8/4P3/2NB1b2/PPP2PPP/R4RK1 b - - 0 13',ARRAY['g8g2','g1h1','g2g4']),
 ('00Vdx',2,'g2g8','2k3rB/ppp2p1p/2np4/8/4P3/2NB1b2/PPP2PPP/R4RK1 b - - 0 13',ARRAY['g8g2','g1h1','g2g4']),
 ('00fxc',4,'e3h3','4r2k/1p3Q2/p4N1p/5P2/1P6/P1Pn1K2/4r3/6R1 b - - 0 36',ARRAY['e8e3','f3g4','d3e5','g4h5','e2h2']),
 ('00j3i',4,'f8f1','5rk1/R5p1/5q1p/8/3p2Q1/1P6/P3rPPP/5RK1 b - - 3 38',ARRAY['f6f2','f1f2','e2e1','f2f1','e1f1']),
 ('00ueM',4,'g7g8r','2kr4/2pR4/2P1K1P1/8/8/4n3/p7/8 w - - 0 50',ARRAY['d7d8','c8d8','g6g7','a2a1q','g7g8q']),
 ('011GG',4,'b2d2','1R1Q4/5ppk/7p/4Pb2/1P6/2b5/3r3P/2KR4 b - - 4 36',ARRAY['d2c2','c1b1','c2b2','b1a1','b2h2']),
 ('011GG',4,'b2e2','1R1Q4/5ppk/7p/4Pb2/1P6/2b5/3r3P/2KR4 b - - 4 36',ARRAY['d2c2','c1b1','c2b2','b1a1','b2h2']),
 ('011GG',4,'b2f2','1R1Q4/5ppk/7p/4Pb2/1P6/2b5/3r3P/2KR4 b - - 4 36',ARRAY['d2c2','c1b1','c2b2','b1a1','b2h2']),
 ('011GG',4,'b2g2','1R1Q4/5ppk/7p/4Pb2/1P6/2b5/3r3P/2KR4 b - - 4 36',ARRAY['d2c2','c1b1','c2b2','b1a1','b2h2']),
 ('012tD',2,'c2d1r','8/5ppk/7p/2pr4/4p3/4P3/1Qp2PPP/R5K1 b - - 2 36',ARRAY['d5d1','a1d1','c2d1q']),
 ('01FU2',2,'h6f8','rnb3k1/pp3p1p/3p2pQ/3Nr3/2P5/3BPN2/Pq1b2PP/3K3n w - - 0 17',ARRAY['d5f6','g8h8','h6h7']),
 ('01Kz0',4,'f8f1','4rr2/1Q4pk/R1p2q1p/8/8/1P1P4/2P2PPP/5RK1 b - - 4 29',ARRAY['f6f2','f1f2','e8e1','f2f1','e1f1']),
 ('01aP5',4,'e8g8','6rk/3Q2bp/p2p4/5p2/Pq6/2p4P/2P5/K3R1R1 w - - 9 35',ARRAY['d7g7','g8g7','e1e8','g7g8','g1g8']),
 ('01lcr',2,'d3e2','2r3k1/5p1p/4pQpP/Bb1p4/p2P4/q2BPP2/1rPK2P1/3R3R b - - 0 25',ARRAY['a3d3','d2e1','d3e3']),
 ('01rQs',4,'e8h8','r5k1/1q2Rp2/p5rp/1p1b2p1/5n2/8/PQ4PP/4R1K1 w - - 4 36',ARRAY['e7e8','a8e8','e1e8','g8h7','b2h8']),
 ('02ZzV',2,'d4b5','8/7b/8/p7/2BNp3/k1Knp3/P7/8 w - - 10 59',ARRAY['c4b3','e3e2','d4c2']),
 ('02fS6',4,'c5b4','r1b2rk1/pppp1ppp/8/8/1KBbP3/3Q2N1/PPq4P/R1B4R b - - 1 15',ARRAY['a7a5','b4a3','d4c5','b2b4','a5b4']),
 ('02yab',2,'e3f2','8/8/8/8/8/4bk1p/2R2Np1/6K1 b - - 7 62',ARRAY['f3g3','c2c8','h3h2']),
 ('034yb',4,'f6h8','3r1r1k/p1p2p1P/4p1p1/4P3/7Q/P3nK2/q5P1/nR6 w - - 0 27',ARRAY['h4f6','h8h7','b1h1','h7g8','h1h8']),
 ('079Gp',4,'f8f1','1r3r2/R5pk/2p4p/3pp3/Q7/8/5RPP/6K1 b - - 0 33',ARRAY['b8b1','a4d1','b1d1','f2f1','d1f1']),
 ('0ISe9',0,'b5c3','1r1r4/p1k3bp/B3p1pn/1nN5/4PP2/2P5/PP4PP/RKBb2NR b - - 6 17',ARRAY['b5a3'])
)
insert into academy.rush_alt_mates183
 select v.* from verified v join academy.rush_bank b on b.id=v.puzzle_id and b.fen=v.root_fen and b.line=v.solution;
do $$ begin
 if (select count(*) from academy.rush_alt_mates183)<>38 then raise exception 'Ranked Rush puzzle bank changed: alternate mate validation must be regenerated'; end if;
end $$;
-- Distinct chess positions ignore the halfmove and fullmove counters.
alter table academy.rush_bank add column position_key183 text generated always as (
 split_part(fen,' ',1)||' '||split_part(fen,' ',2)||' '||split_part(fen,' ',3)||' '||split_part(fen,' ',4)
) stored;
create index rush_position_key183 on academy.rush_bank(position_key183);

create or replace function public.rush_play(action text,kind text default null,run_id uuid default null,seq int default null,uci text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me text:='u:'||auth.uid()::text;
 r academy.rush_runs;
 p academy.rush_bank;
 t timestamptz;
 verdict text:='open';
 deal boolean:=false;
 alternate_mate boolean:=false;
 selected_phase text:=coalesce(nullif(split_part(kind,':',2),''),'mixed');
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
     return jsonb_build_object('status','done','mode',r.mode,'phase',r.phase,'score',r.score,'strikes',r.strikes);
   end if;
   if selected_phase not in ('mixed','opening','middle','end') then return '{"error":"Invalid phase"}'; end if;
   kind:=split_part(kind,':',1);
   if kind is null or kind not in ('survival','3','5') then return '{"error":"Invalid mode"}'; end if;
   if (select count(*) from academy.rush_runs where player=me and started>t-interval '1 minute')>=12
   then return '{"error":"Too many starts. Wait a minute."}'; end if;
   insert into academy.rush_runs(player,mode,phase,started,touched,deadline)
   values(me,kind,selected_phase,t,t,t+case kind when '3' then interval '3 minutes' when '5' then interval '5 minutes' else interval '24 hours' end)
   returning * into r;
   deal:=true;
 elsif action in ('move','finish') then
   if run_id is distinct from r.id or seq is distinct from r.revision then return '{"error":"Run changed. Resume to synchronize."}'; end if;
   if action='finish' then r.ended:=t;
   else
     if t-r.touched<interval '120 milliseconds' then return '{"error":"Too fast. Resume to continue."}'; end if;
     if uci is null or uci !~ '^[a-h][1-8][a-h][1-8][qrbn]?$' then return '{"error":"Invalid move"}'; end if;
     select * into strict p from academy.rush_bank where id=r.seen[cardinality(r.seen)];
     select exists(select from academy.rush_alt_mates183 x where x.puzzle_id=p.id and x.ply=r.ply and x.move_uci=uci
       and x.root_fen=p.fen and x.solution=p.line) into alternate_mate;
     if uci<>p.line[r.ply+1] and not alternate_mate then
       r.strikes:=r.strikes+1; verdict:='miss'; deal:=true;
       if r.strikes=3 then r.ended:=t; end if;
     elsif alternate_mate or r.ply+1=cardinality(p.line) then
       r.score:=r.score+1; verdict:='solved'; deal:=true;
     else r.ply:=r.ply+2; verdict:='reply';
     end if;
     r.revision:=r.revision+1; r.touched:=t;
   end if;
 elsif action is null or action not in ('resume','start') then return '{"error":"Invalid action"}';
 end if;
 if deal and r.ended is null then
   select * into p from (select b.* from academy.rush_bank b where (r.phase='mixed' or b.phase=r.phase)
      and not(b.id=any(r.seen)) and b.position_key183 not in (select s.position_key183 from academy.rush_bank s where s.id=any(r.seen))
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
 return jsonb_build_object('id',r.id,'seq',r.revision,'mode',r.mode,'phase',r.phase,'score',r.score,'strikes',r.strikes,
   'status',case when r.ended is null then 'open' else 'done' end,'result',verdict,
   'remaining',ceil(extract(epoch from r.deadline-clock_timestamp())*1000),
   'fen',p.fen,'rating',p.rating,'history',p.line[1:r.ply]);
end $$;
revoke all on function public.rush_play(text,text,uuid,int,text) from public,anon,authenticated;
grant execute on function public.rush_play(text,text,uuid,int,text) to authenticated;

