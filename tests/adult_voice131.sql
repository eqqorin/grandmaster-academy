begin;
-- Run after the migration. Only synthetic accounts and random game IDs.
-- Keep the transaction open until the final ROLLBACK. No provider requests.
set local plpgsql.check_asserts=on;
do $test$
declare
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
  ha text:='Test'||left(replace(a::text,'-',''),13);
  hb text:='Test'||left(replace(b::text,'-',''),13);
  g uuid:=gen_random_uuid();
  sa uuid:=gen_random_uuid(); sb uuid:=gen_random_uuid();
  ra uuid; rb uuid;
  pa jsonb:=jsonb_build_object('id',g,'tab',gen_random_uuid());
  pb jsonb:=jsonb_build_object('id',g,'tab',gen_random_uuid());
  callid uuid; info jsonb; exp text; fn text;
  quota text:='adult131/'||to_char(clock_timestamp() at time zone 'UTC','YYYY-MM');
begin
  foreach fn in array array['public.academy_id_begin131(uuid,text)',
    'public.academy_id_bind131(uuid,uuid,uuid)','public.academy_id_finish131(uuid,uuid,uuid,text)',
    'public.academy_id_get131(uuid)'] loop
    assert not has_function_privilege('anon',fn,'execute');
    assert not has_function_privilege('authenticated',fn,'execute');
    assert has_function_privilege('service_role',fn,'execute');
  end loop;
  assert not has_table_privilege('authenticated','academy.adult_checks131','select,insert,update,delete');
  assert not has_table_privilege('service_role','academy.adult_checks131','select,insert,update,delete');
  assert not has_function_privilege('anon','public.academy_id_status131()','execute');
  assert not has_function_privilege('anon','public.academy_id_badges131(text[])','execute');
  assert has_function_privilege('authenticated','public.academy_id_status131()','execute');
  assert has_function_privilege('authenticated','public.academy_id_badges131(text[])','execute');

  insert into auth.users(id,email,email_confirmed_at) values
    (a,a::text||'@example.invalid',now()),(b,b::text||'@example.invalid',now());
  insert into academy.players(id,handle) values ('u:'||a::text,ha),('u:'||b::text,hb);
  insert into academy.dashboard_admins(user_id) values(a);
  insert into academy.games(id,w,b,kind,seconds,inc,white_ms,black_ms)
    values(g,'u:'||a::text,'u:'||b::text,'friend',300,0,300000,300000);
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
  assert public.academy_id_status131()->>'status'='none';
  -- Even an administrator cannot recover previously negotiated signals.
  insert into academy.voice96(game,caller_white,caller_tab,other_tab,other_seen,answered)
    values(g,true,(pa->>'tab')::uuid,(pb->>'tab')::uuid,now(),'old signal');
  foreach fn in array array['status','ask','accept','offer','answer'] loop
    assert public.academy_room96(fn,pa)='{"state":"unverified"}'::jsonb;
  end loop;
  assert not exists(select from academy.voice96 where game=g);
  assert public.academy_id_begin131(a,'unsupported')->>'error'='unavailable';
  ra:=(public.academy_id_begin131(a,'didit')->>'reference')::uuid;
  rb:=(public.academy_id_begin131(b,'didit')->>'reference')::uuid;
  assert ra is not null and rb is not null and ra<>rb;
  assert public.academy_id_status131()='{"verified":false,"status":"none","expires":null}'::jsonb;
  assert public.academy_id_get131(a)->>'status'='pending';
  assert public.academy_id_begin131(a,'didit')->>'error'='slow';
  assert public.academy_id_finish131(a,ra,sa,'verified')->>'ok'='false';
  assert public.academy_id_bind131(a,rb,sa)->>'ok'='false';
  assert public.academy_id_bind131(a,ra,sa)->>'ok'='true';
  assert public.academy_id_status131()->>'status'='pending';
  assert public.academy_id_bind131(a,ra,sa)->>'ok'='true';
  assert public.academy_id_bind131(a,ra,sb)->>'ok'='false';
  assert public.academy_id_bind131(b,rb,sa)->>'ok'='false';
  assert public.academy_id_bind131(b,rb,sb)->>'ok'='true';
  assert public.academy_id_finish131(a,ra,sb,'verified')->>'ok'='false';
  assert public.academy_id_finish131(a,rb,sa,'verified')->>'ok'='false';
  assert public.academy_id_finish131(a,ra,sa,'verified')->>'ok'='true';
  info:=public.academy_id_status131();
  assert info->>'verified'='true' and not (info ?| array['reference','session','provider']);
  exp:=info->>'expires';
  assert public.academy_id_finish131(a,ra,sa,'verified')->>'ok'='true';
  assert exp=public.academy_id_get131(a)->>'expires';
  assert public.academy_id_begin131(a,'didit')->>'error'='verified';
  assert public.academy_id_badges131(array[lower(ha),hb])=jsonb_build_object(lower(ha),true,hb,false);
  assert public.academy_id_badges131(array_fill(ha,array[101]))='{}'::jsonb;
  assert academy.room96('ask',pa)->>'state'='unverified';
  assert public.academy_id_finish131(b,rb,sb,'verified')->>'ok'='true';
  info:=public.academy_room96('ask',pa);
  assert info->>'state'='pending';
  callid:=(info->>'call')::uuid;
  pa:=pa||jsonb_build_object('call',callid);
  pb:=pb||jsonb_build_object('call',callid);
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated')::text,true);
  assert public.academy_room96('status',pb)->>'state'='invited';
  assert public.academy_room96('accept',pb)->>'state'='ready';
  update academy.voice96 set offered='sensitive test signal' where game=g;
  update academy.adult_checks131 set expires_at=now()-interval '1 minute' where user_id=a;
  assert public.academy_id_badges131(array[ha,hb])=jsonb_build_object(ha,false,hb,true);
  assert public.academy_room96('status',pb)='{"state":"unverified"}'::jsonb;
  assert not exists(select from academy.voice96 where game=g);
  assert public.academy_id_finish131(a,ra,sa,'verified')->>'ok'='false';
  assert public.academy_id_get131(a)->>'status'='expired';
  update academy.adult_checks131 set expires_at=now()+interval '1 day' where user_id=a;
  assert public.academy_room96('ask',pb)->>'state'='pending';
  assert public.academy_id_finish131(b,rb,sb,'revoked')->>'ok'='true';
  assert not exists(select from academy.voice96 where game=g);
  assert public.academy_id_finish131(b,rb,sb,'verified')->>'ok'='false';
  assert public.academy_id_status131()->>'status'='revoked';
  update academy.adult_checks131 set started_at=now()-interval '1 minute',
    previous_start=now()-interval '2 minutes',third_start=now()-interval '3 minutes' where user_id=b;
  assert public.academy_id_begin131(b,'didit')->>'error'='slow';
  update academy.adult_checks131 set third_start=null where user_id=b;
  update academy.guest_limits set hits=25 where bucket=quota;
  assert public.academy_id_begin131(b,'didit')->>'error'='quota';
  delete from academy.games where id=g;
  delete from auth.users where id in (a,b);
  assert not exists(select from academy.adult_checks131 where user_id in (a,b));
end $test$;
rollback;
