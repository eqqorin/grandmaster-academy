-- Run in an isolated transaction with the same pg_temp fixture as the multiplayer suite.
-- Map the migration target and helper references to the temporary play, finish and save_game routines first.
do $tests$
declare
  white_id text:='u:11111111-1111-1111-1111-111111111111';
  black_id text:='u:22222222-2222-2222-2222-222222222222';
  g uuid; record_case record; result_json jsonb;
begin
  insert into pg_temp.users(id) values(substring(white_id from 3)::uuid),(substring(black_id from 3)::uuid);
  insert into pg_temp.players(id,handle) values(white_id,'Alpha'),(black_id,'Bravo');
  for record_case in select * from (values
    (array['d2d3','d7d6','c1f4','c8d7','f4d6','b7b5','d6e7','g8e7','g2g4','g7g6','f2f4','d7g4','f4f5','f7f6','f5g6','g4e2','d1e2','b8d7','g6h7','d7b8','e2e7','f8e7','h2h4','d8d7','e1d2','b8c6','h4h5','e8f8','d3d4','a8d8','f1b5','d8e8','b5c6','d7d5','c6d5','e7a3','b1a3','a7a5','a3b5','h8h7','b5c7','h7h6','c7e8','f6f5','d5c4','h6b6','e8f6','f8e7','c4f7','e7f8','b2b4','b6b8','b4a5','b8c8','f7g6','c8c3','g6f5','c3c4','f6d7','f8e7','d7f6','e7d8','f5g4','c4c3','d2c3','d8c7'],'1/2-1/2'),
    (array['d2d3','d7d5','d3d4','b8c6','b2b4','c6d4','b4b5','d4c2','d1c2','c7c5','c2c4','d5c4','g2g3','e7e6','a2a3','d8g5','b5b6','a7b6','e1d1','g5g3','g1f3','g3h2','a3a4','h2f2','h1h3','f2f3','h3h1','f3h1','d1c2','a8a4','c1g5','h1f1','b1d2','a4a1','g5d8','e8d8','c2b2','f1e2','b2c3','e2d2','c3d2'],'1/2-1/2'),
    (array[]::text[],'0-1'),
    (array['e2e4'],'1-0'),
    (array['e2e4','a7a6','e4e5','d7d5','e5d6'],'1-0'),
    (array['e2e4','e7e5','g1f3','b8c6','f1c4','g8f6','e1g1'],'1-0'),
    (array['a2a4','h7h5','a4a5','h5h4','a5a6','h4h3','a6b7','h3g2','b7a8n'],'1-0')
  ) as cases(moves,expected) loop
    update pg_temp.players set rating=case when id=white_id and record_case.expected='1/2-1/2' and cardinality(record_case.moves)=41 then 400 else 200 end;
    insert into pg_temp.games(w,b,kind,rated,seconds,inc,moves,stamp,white_ms,black_ms)
    values(white_id,black_id,'queue',true,60,0,record_case.moves,clock_timestamp()-interval '61 seconds',60000,60000) returning id into g;
    result_json:=pg_temp.play(white_id,'read',jsonb_build_object('id',g));
    perform pg_temp.check_case(result_json->>'result'=record_case.expected,'timeout after '||cardinality(record_case.moves)||' plies');
    perform pg_temp.check_case(result_json->>'version'='1','settlement');
    perform pg_temp.check_case((result_json->>'delta')::int=case record_case.expected when '1-0' then 16 when '0-1' then -16 else case when cardinality(record_case.moves)=41 then -8 else 0 end end,'delta');
    perform pg_temp.check_case(pg_temp.play(black_id,'read',jsonb_build_object('id',g))->>'version'='1','no repeated settlement');
    perform pg_temp.check_case((select rating from pg_temp.players where id=white_id)=(case when cardinality(record_case.moves)=41 then 400 else 200 end)+(result_json->>'delta')::int,'white rating');
    perform pg_temp.check_case((select rating from pg_temp.players where id=black_id)=200-(result_json->>'delta')::int,'black rating');
  end loop;
end $tests$;
select count(*) as passed,count(*) filter(where result='1/2-1/2') as draws from pg_temp.games;
rollback;
