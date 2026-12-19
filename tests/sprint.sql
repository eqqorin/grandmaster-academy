-- Temporary fixture only. Use the mapped migration and a disposable puzzle bank.
insert into pg_temp.users(id) values('11111111-1111-1111-1111-111111111111'),('22222222-2222-2222-2222-222222222222');
insert into pg_temp.players select 'u:'||id::text,case when left(id::text,1)='1' then 'Alpha' else 'Bravo' end from pg_temp.users;
insert into pg_temp.player_regions select id,'US' from pg_temp.users;
do $test$
declare
 d date:=(now() at time zone 'UTC')::date;
 who text:='11111111-1111-1111-1111-111111111111';
 second_id text:='22222222-2222-2222-2222-222222222222';
 x jsonb; y jsonb; ans text; t timestamptz;
begin
 if pg_temp.sprint_board()->'mine'<>'null'::jsonb then raise exception 'guest';end if;
 perform set_config('test.subject',who,true);
 x:=pg_temp.sprint_play(d,1);
 select started into t from pg_temp.sprint_attempts;
 y:=pg_temp.sprint_play(d,1);
 if x->>'fen' is null or x->>'fen'<>y->>'fen' or (select started from pg_temp.sprint_attempts)<>t then raise exception 'resumed clock';end if;
 for n in 1..5 loop
   x:=pg_temp.sprint_play(d,n);
   select answer into ans from pg_temp.sprint_bank where fen=x->>'fen';
   if n<>3 then
     update pg_temp.sprint_attempts set started=clock_timestamp()-case when n=4 then interval '31 seconds' else interval '2 seconds' end where slot=n;
   end if;
   y:=pg_temp.sprint_play(d,n,case when n=2 then 'incorrect' else ans end);
   if y->>'status' is distinct from (array['solved','miss','review','expired','solved'])[n] then raise exception 'result % %',n,y;end if;
   if pg_temp.sprint_play(d,n,ans)<>y then raise exception 'second finish';end if;
 end loop;
 x:=pg_temp.sprint_board();
 if x#>>'{mine,solves}' is distinct from '2' or x#>>'{mine,code}'<>'US' or x::text like '%'||who||'%' then raise exception 'ranking';end if;
 perform set_config('test.subject',second_id,true);
 x:=pg_temp.sprint_play(d,1);
 select answer into ans from pg_temp.sprint_bank where fen=x->>'fen';
 update pg_temp.sprint_attempts set started=clock_timestamp()-interval '1 second' where player='u:'||second_id;
 perform pg_temp.sprint_play(d,1,ans);
 insert into pg_temp.sprint_decks values(d-8,array[1,2,3,4,5]);
 insert into pg_temp.sprint_attempts select 'u:'||who,d-8,n,now()-interval '8 days',1100,'solved' from generate_series(1,3)n;
 x:=pg_temp.sprint_board('week','Alpha');
 if x#>>'{mine,place}' is distinct from '2' or x#>>'{mine,percentile}'<>'50.0' or x#>>'{profile,solves}'<>'2' or x->>'profileMedal'<>'1' then raise exception 'period or badge %',x;end if;
 if pg_temp.sprint_board('all')#>>'{leaders,0,solves}' is distinct from '5' then raise exception 'lifetime';end if;
 if pg_temp.sprint_flags() is not null then raise exception 'member flags'; end if;
 insert into pg_temp.dashboard_admins values(who::uuid);
 perform set_config('test.subject',who,true);
 if pg_temp.sprint_flags()#>>'{0,handle}' is distinct from 'Alpha' then raise exception 'owner review';end if;
 perform set_config('test.subject','',true);
 if pg_temp.sprint_board()->'attempts'<>'[]'::jsonb then raise exception 'private history';end if;
end $test$;
select 'passed' as tests,has_function_privilege('anon','pg_temp.sprint_play(date,integer,text)','EXECUTE') as guest_play,
has_table_privilege('authenticated','pg_temp.sprint_bank','SELECT') as bank_read,
has_table_privilege('authenticated','pg_temp.sprint_attempts','UPDATE') as score_edit;
rollback;
