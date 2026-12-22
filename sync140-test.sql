-- Run entirely inside BEGIN ... ROLLBACK, following the candidate schema SQL.
-- The fixture block also rolls back internally, including on an assertion error.
do $test$
declare
  u1 uuid:=gen_random_uuid(); u2 uuid:=gen_random_uuid(); u3 uuid:=gen_random_uuid();
  actor1 text:='u:'||u1; actor2 text:='u:'||u2;
  h1 text:='Test'||left(u1::text,7); h2 text:='Test'||left(u2::text,7); h3 text:='Test'||left(u3::text,7);
  doc jsonb:='{"title":"Irish gambit","folder":"Chess","chapters":[{"title":"My line","fen":"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1","root":{"kids":[{"san":"e4","kids":[]}]} }]}';
  row140 jsonb; op jsonb;
begin
  if has_function_privilege('anon','public.academy_study140(text,jsonb)','EXECUTE')
     or has_table_privilege('authenticated','academy.study140','SELECT')
     or has_table_privilege('authenticated','academy.study140_member','INSERT')
     or not has_function_privilege('authenticated','public.academy_study140(text,jsonb)','EXECUTE')
  then raise exception 'study ACL error'; end if;
  if academy.study140_screen(jsonb_set(doc,'{chapters,0,root,note}','"https://example.com"'))
    or academy.study140_screen(jsonb_set(doc,'{chapters,0,root,question}','"https://example.com"'))
    or academy.study140_screen(jsonb_set(doc,'{chapters,0,root,kids,0,question}','"https://example.com"'))
    then raise exception 'root or nested question moderation'; end if;
  perform set_config('request.jwt.claim.sub','',true);
  perform set_config('request.jwt.claims','{}',true);
  if public.academy_study140('info','{}')->>'error' is distinct from 'auth' then raise exception 'guest';end if;
  insert into academy.players(id,handle) values(actor1,h1),(actor2,h2),('u:'||u3,h3);
  insert into auth.users(id,email_confirmed_at,is_anonymous) values(u1,now(),false),(u2,now(),false),(u3,now(),false);
  insert into academy.dashboard_admins(user_id) values (u3);
  perform set_config('request.jwt.claim.sub',u1::text,true);
  set local role authenticated;
  row140:=public.academy_study140('save',jsonb_build_object('revision',0,'doc',doc));
  if row140->>'role' is distinct from 'owner' or row140->>'status' is distinct from 'private' then raise exception 'study create failed: %',row140; end if;
  op:=jsonb_build_object('id',row140->>'id');
  if public.academy_study140('get',op||'{"revision":1}'::jsonb) is distinct from '{"unchanged":true}'::jsonb then raise exception 'poll';end if;
  if public.academy_study140('list','{"scope":"mine"}')->0->>'title' is distinct from 'Irish gambit' then raise exception 'mine';end if;
  perform set_config('request.jwt.claim.sub',u2::text,true);
  if public.academy_study140('get',op)->>'error' is distinct from 'access' then raise exception 'reader access';end if;
  perform set_config('request.jwt.claim.sub',u1::text,true);
  row140:= public.academy_study140('share',op||jsonb_build_object('revision',1,'role','viewer','name',upper(h2)));
  if row140->'members'->0->>'name' is distinct from h2 then raise exception 'invite %',row140;end if;
  perform set_config('request.jwt.claim.sub',u2::text,true);
  if public.academy_study140('list','{"scope":"shared"}')->0->>'role' is distinct from 'viewer' then raise exception 'shared list';end if;
  if public.academy_study140('save',op||jsonb_build_object('revision',2,'doc',doc))->>'error' is distinct from 'access' then raise exception 'viewer write';end if;
  if public.academy_study140('remove',op||'{"revision":2}'::jsonb)->>'error' is distinct from 'access' then raise exception 'viewer remove';end if;
  perform set_config('request.jwt.claim.sub',u1::text,true);
  perform public.academy_study140('share',op||jsonb_build_object('revision',2,'role','editor','name',h2));
  perform set_config('request.jwt.claim.sub',u2::text,true);
  row140:= public.academy_study140('save',op||jsonb_build_object('revision',3,'doc',doc));
  if row140->>'role' is distinct from 'editor' or row140->>'revision' is distinct from '4' then raise exception 'editor %',row140;end if;
  if public.academy_study140('save',op||jsonb_build_object('revision',3,'doc',doc))->>'error' is distinct from 'conflict' then raise exception 'stale write';end if;
  if public.academy_study140('save',op||jsonb_build_object('revision',4,'doc',jsonb_set(doc,'{chapters,0,root,kids,0,note}','"https://example.com"')))->>'error' is distinct from 'moderation' then raise exception 'moderation';end if;
  if public.academy_study140('share',op||'{"revision":4,"role":"public"}'::jsonb)->>'error' is distinct from 'access' then raise exception 'editor share';end if;
  reset role;
  insert into academy.connections(src,dst,blocked) values(actor2,actor1,true);
  if public.academy_study140('get',op)->>'error' is distinct from 'access' then raise exception 'blocked access';end if;
  delete from academy.connections where src=actor2 and dst=actor1;
  perform set_config('request.jwt.claim.sub',u1::text,true);
  if public.academy_study140('share',op||'{"revision":4,"role":"public"}'::jsonb)->>'status' is distinct from 'pending' then raise exception 'submission';end if;
  if public.academy_study140('share',op||'{"revision":5,"role":"approve"}'::jsonb)->>'error' is distinct from 'access' then raise exception 'moderator permission';end if;
  perform set_config('request.jwt.claim.sub',u3::text,true);
  if public.academy_study140('share',op||'{"revision":5,"role":"approve"}'::jsonb)->>'status' is distinct from 'published' then raise exception 'approval';end if;
  perform set_config('request.jwt.claim.sub',u1::text,true);
  if public.academy_study140('list','{"scope":"public","query":"Irish gambit"}')->0->>'role' is distinct from 'owner' then raise exception 'discovery';end if;
  if public.academy_study140('save',op||jsonb_build_object('revision',6,'doc',doc))->>'status' is distinct from 'pending' then raise exception 'reapproval';end if;
  if public.academy_study140('share',op||jsonb_build_object('revision',7,'role','remove','name',h2))->>'revision' is distinct from '8' then raise exception 'uninvite';end if;
  perform set_config('request.jwt.claim.sub',u2::text,true);
  if public.academy_study140('get',op)->>'error' is distinct from 'access' then raise exception 'revocation';end if;
  perform set_config('request.jwt.claim.sub',u1::text,true);
  insert into academy.games(w,b,kind,seconds,inc,white_ms,black_ms) values(actor1,actor2,'queue',300,0,300000,300000);
  if public.academy_study140('info','{}')->>'active' is distinct from 'true'
    or public.academy_study140('get',op)->>'error' is distinct from 'active' then raise exception 'live match gate'; end if;
  update academy.games set stamp=now()-interval '6 minutes' where w=actor1;
  if public.academy_study140('info','{}')->>'active' is distinct from 'false' then raise exception 'expired regular match';end if;
  delete from academy.games where w=actor1;
  insert into academy.connections(src,dst,blocked) values(actor1,actor2,false),(actor2,actor1,false);
  insert into academy.custom119(host,guest,host_side,fen,seconds,white_ms,black_ms,status)
    values(actor1,actor2,'w',doc#>>'{chapters,0,fen}',180,180000,180000,'active');
  if public.academy_study140('info','{}')->>'active' is distinct from 'true' then raise exception 'custom match';end if;
  update academy.custom119 set stamp=now()-interval '4 minutes' where host=actor1;
  if public.academy_study140('info','{}')->>'active' is distinct from 'false' then raise exception 'expired custom match';end if;
  update academy.custom119 set seconds=0,white_ms=0,black_ms=0 where host=actor1;
  if public.academy_study140('info','{}')->>'active' is distinct from 'true' then raise exception 'untimed custom match';end if;
  delete from academy.custom119 where host=actor1;
  if public.academy_study140('remove',op||'{"revision":8}'::jsonb)->>'removed' is distinct from 'true' then raise exception 'remove';end if;
  row140:=public.academy_study140('save',jsonb_build_object('revision',0,'doc',doc));
  perform public.academy_study140('share',jsonb_build_object('id',row140->>'id','revision',1,'role','editor','name',h2));
  if not exists(select from academy.study140_member where player=actor2) then raise exception 'cascade fixture';end if;
  delete from academy.players where id=actor2;
  if exists(select from academy.study140_member where player=actor2) then raise exception 'member cascade';end if;
  delete from academy.players where id=actor1;
  if exists(select from academy.study140 where author=actor1) then raise exception 'study cascade';end if;
  raise sqlstate 'P0140';
exception when sqlstate 'P0140' then null;
end
$test$;
select 'study140 checks passed' test_result;
