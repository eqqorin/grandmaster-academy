-- Use temporary players, games and player_regions tables and pg_temp.academy_players
-- in a disposable transaction. No public or application tables are referenced.
insert into pg_temp.players(id,handle) values ('a','Alpha'),('b','Bravo'),('c','Charlie');
insert into pg_temp.games(w,b,kind,rated,result,reason,moves,delta) values
('a','b','queue',true,'1-0','Resignation','{e2e4}',16),
('b','a','queue',true,'1/2-1/2','Agreement','{}',0),
('a','b','queue',false,'0-1','Time','{}',0),
('a','b','friend',false,'1-0','Time','{}',0),
('a','b','rematch',false,'0-1','Time','{}',0),
('a','b','queue',true,null,null,'{}',0),
('a','b','queue',true,'cancelled',null,'{}',0);
do $checks$
declare a jsonb; b jsonb;
begin
 a:=pg_temp.academy_players('','alpha');
 b:=pg_temp.academy_players('','Bravo',0,'rated');
 if a->>'games' is distinct from '3' or a->>'wins'<>'1' or a->>'losses'<>'1' or a->>'draws'<>'1' then raise exception 'public games %',a;end if;
 if b->>'games' is distinct from '2' or b->>'losses'<>'1' or not (b->'recent' @> '[{"change":-16,"moves":["e2e4"]}]') then raise exception 'black %',b;end if;
 if pg_temp.academy_players('','ALPHA',0,'casual')->>'games'<>'1' or pg_temp.academy_players('','Charlie')->>'games'<>'0' then raise exception 'filters';end if;
 if pg_temp.academy_players('LPH')#>>'{players,0,handle}' is distinct from 'Alpha' or pg_temp.academy_players('','missing')->>'missing'<>'true' then raise exception 'search';end if;
 if a::text ~ '"(id|user_id|w|b|email|reserved|offer)"\s*:' then raise exception 'identifier';end if;
end $checks$;
select 'passed' as checks;
rollback;
