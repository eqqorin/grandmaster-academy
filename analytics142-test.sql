-- Test only within BEGIN ... ROLLBACK. Random accounts and games are also
-- discarded by the nested block on success. No test creates a live invite.
do $test$
declare
  ids uuid[]:='{}'; actors text[]:='{}';
  me text;
  data jsonb;
  row142 jsonb;
  sample_moves text[]:=array['f2f3','e7e5','g2g4','d8h4'];
  low142 int:=40000;
begin
  if has_function_privilege('anon','public.academy_peers142()','EXECUTE')
     or has_function_privilege('anon','academy.peers142()','EXECUTE')
     or not has_function_privilege('authenticated','public.academy_peers142()','EXECUTE')
  then raise exception 'peer ACL'; end if;
  perform set_config('request.jwt.claim.sub','',true);
  perform set_config('request.jwt.claims','{}',true);
  if public.academy_peers142()->>'error' is distinct from 'auth' then raise exception 'guest access'; end if;
  for i in 1..8 loop
    ids[i]:=gen_random_uuid();actors[i]:='u:'||ids[i]::text;
    insert into academy.players(id,handle) values(actors[i],'Qa'||left(ids[i]::text,8));
    insert into auth.users(id,email_confirmed_at,is_anonymous) values(ids[i],now(),false);
    update academy.clock_ratings set rating=low142+case when i=7 then 400 when i=8 then 399 else 0 end
      where player=actors[i];
  end loop;
  me:=actors[1];
  perform set_config('request.jwt.claim.sub',ids[1]::text,true);
  set local role authenticated;
  data:=public.academy_peers142();
  if jsonb_array_length(data->'clocks') is distinct from 5 then raise exception 'clock count';end if;
  reset role;
  -- 4 eligible peers, one with too few results and one in a different band.
  -- Player 8 is unverified. Uneven game counts must not weight a peer more.
  update auth.users set email_confirmed_at=null where id=ids[8];
  for i in 2..8 loop
    for j in 1..case when i=2 then 6 when i=6 then 2 else 3 end loop
      insert into academy.games(w,b,kind,rated,seconds,inc,moves,white_ms,black_ms,result,reason,stamp)
        values(me,actors[i],'queue',true,600,0,sample_moves,500000,500000,
          case when i=2 then '0-1' when i=3 then '1/2-1/2' else '1-0' end,
          case when i=3 then 'Agreement' else 'Checkmate' end, now()-interval '1 day');
    end loop;
  end loop;
  -- Non-public, unrated, cancelled and stale games must not qualify player 6.
  insert into academy.games(w,b,kind,rated,seconds,inc,white_ms,black_ms,result,stamp)
    values(me,actors[6],'friend',true,600,0,1,1,'1-0',now()),
          (me,actors[6],'queue',false,600,0,1,1,'1-0',now()),
          (me,actors[6],'queue',true,600,0,1,1,'cancelled',now()),
          (me,actors[6],'queue',true,600,0,1,1,'1-0',now()-interval '91 days');
  select r into row142 from jsonb_array_elements(public.academy_peers142()->'clocks') r where r->>'pool'='Rapid';
  if row142->>'peers' is not null or (row142#>>'{me,games}')::int is distinct from 23
    then raise exception 'small cohort or game filters';end if;
  update auth.users set email_confirmed_at=now() where id=ids[8];
  set local role authenticated;
  data:=public.academy_peers142();
  select r into row142 from jsonb_array_elements(data->'clocks') r where r->>'pool'='Rapid';
  if not (row142 @> '{"low":40000,"high":40399,"peers":{"players":5,"score":30,"draws":20,"mated":60,"turns":2},"me":{"games":23,"score":67.4,"draws":13,"mated":26.1}}')
    then raise exception 'peer or self averages %',row142;end if;
  if exists(select from jsonb_array_elements(data->'clocks') r where r->>'pool'<>'Rapid' and r->>'peers' is not null)
    or data::text like '%u:%' or data::text like '%f2f3%' or data::text like '%Qa%'
    then raise exception 'unexpected disclosure';end if;
  perform set_config('request.jwt.claim.sub',ids[7]::text,true);
  select r into row142 from jsonb_array_elements(public.academy_peers142()->'clocks') r where r->>'pool'='Rapid';
  if row142->>'peers' is not null or (row142#>>'{me,games}')::int is distinct from 3
    then raise exception 'other player or band';end if;
  reset role;
  update auth.users set email_confirmed_at=null where id=ids[7];
  if public.academy_peers142()->>'error' is distinct from 'auth' then raise exception 'ineligible caller'; end if;
  raise sqlstate 'P0142';
exception when sqlstate 'P0142' then null;
end $test$;
select 'peer142 checks passed' as result;
