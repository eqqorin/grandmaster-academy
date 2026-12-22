-- Rollback-only fixture. Wrap candidate migration and this file in BEGIN/ROLLBACK.
do $test$
declare
  u1 uuid:=gen_random_uuid(); u2 uuid:=gen_random_uuid(); u3 uuid:=gen_random_uuid(); u4 uuid:=gen_random_uuid();
  a text:='u:'||u1; b text:='u:'||u2; c text:='u:'||u3; d text:='u:'||u4;
  h1 text:='Test'||left(u1::text,7); h2 text:='Test'||left(u2::text,7);
  h3 text:='Test'||left(u3::text,7); h4 text:='Test'||left(u4::text,7);
  doc jsonb:='{"title":"Italian game","folder":"Chess","chapters":[{"title":"My line","fen":"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1","root":{"kids":[{"san":"e4","kids":[]}]} }]}';
  op jsonb; x jsonb; path jsonb; vote jsonb; ticket1 jsonb; ticket2 jsonb;
begin
  if has_function_privilege('anon','public.academy_study141(text,jsonb)','EXECUTE')
    or has_function_privilege('authenticated','academy.study141_notify(uuid)','EXECUTE')
    or has_table_privilege('authenticated','academy.study141_board','SELECT')
    or has_table_privilege('authenticated','academy.study141_review','INSERT')
    or not has_function_privilege('authenticated','public.academy_study141(text,jsonb)','EXECUTE')
    then raise exception 'study141 grants'; end if;
  perform set_config('request.jwt.claim.sub','',true);
  perform set_config('request.jwt.claims','{}',true);
  if public.academy_study141('trends','{}')->>'error' is distinct from 'auth' then raise exception 'guest'; end if;
  insert into academy.players(id,handle) values(a,h1),(b,h2),(c,h3),(d,h4);
  insert into auth.users(id,email_confirmed_at,is_anonymous) values(u1,now(),false),(u2,now(),false),(u3,now(),false),(u4,now(),false);
  insert into academy.dashboard_admins(user_id) values(u3);
  perform set_config('request.jwt.claim.sub',u1::text,true);
  set local role authenticated;
  x:=public.academy_study140('save',jsonb_build_object('revision',0,'doc',doc));
  op:=jsonb_build_object('id',x->>'id');
  path:=op||'{"revision":2,"index":0,"history":["e4"]}'::jsonb;
  if public.academy_study141('lead',path)->>'error' is distinct from 'access' then raise exception 'private lead'; end if;
  perform public.academy_study140('share',op||jsonb_build_object('revision',1,'role','editor','name',h2));
  if public.academy_study141('lead',path||'{"history":["e5"]}'::jsonb)->>'error' is distinct from 'invalid' then raise exception 'arbitrary line'; end if;
  if public.academy_study141('lead',path||'{"revision":1}'::jsonb)->>'error' is distinct from 'conflict' then raise exception 'stale cursor'; end if;
  x:=public.academy_study141('lead',path);
  if x->>'ok' is distinct from 'true' then raise exception 'owner lead %',x; end if;
  perform set_config('request.jwt.claim.sub',u4::text,true);
  if public.academy_study141('sync',path)->>'error' is distinct from 'access' then raise exception 'private read'; end if;
  perform set_config('request.jwt.claim.sub',u2::text,true);
  if public.academy_study141('lead',path)->>'error' is distinct from 'access' then raise exception 'editor lead'; end if;
  if public.academy_study141('reviews',op)->>'error' is distinct from 'access' then raise exception 'private ratings'; end if;
  x:=public.academy_study141('sync',path);
  if x#>>'{record,unchanged}' is distinct from 'true' or x#>>'{cursor,history,0}' is distinct from 'e4' then raise exception 'sync %',x; end if;
  reset role;
  if not exists(select from realtime.messages where topic='study141-'||(op->>'id') and event='refresh')
    then raise exception 'missing broadcast'; end if;
  update academy.study141_board set expires=now()-interval '1 min' where study=(op->>'id')::uuid;
  if public.academy_study141('sync',path)->>'cursor' is not null then raise exception 'expiry'; end if;
  perform set_config('request.jwt.claim.sub',u1::text,true);
  perform public.academy_study141('lead',path);
  perform public.academy_study140('share',op||'{"revision":2,"role":"public"}'::jsonb);
  x:=public.academy_study141('sync',path);
  if x#>>'{record,revision}' is distinct from '3' or x->>'cursor' is not null then raise exception 'advance %',x; end if;
  perform public.academy_study141('end',op);
  if exists(select from academy.study141_board where study=(op->>'id')::uuid) then raise exception 'end'; end if;
  perform set_config('request.jwt.claim.sub',u3::text,true);
  perform public.academy_study140('share',op||'{"revision":3,"role":"approve"}'::jsonb);
  vote:=op||'{"revision":4,"stars":5,"body":"Clear positional plans"}'::jsonb;
  perform set_config('request.jwt.claim.sub',u1::text,true);
  if public.academy_study141('rate',vote)->>'error' is distinct from 'access' then raise exception 'self'; end if;
  perform set_config('request.jwt.claim.sub',u2::text,true);
  if public.academy_study141('rate',vote)->>'error' is distinct from 'access' then raise exception 'editor'; end if;
  perform set_config('request.jwt.claim.sub',u4::text,true);
  if public.academy_study141('queue','{}')->>'error' is distinct from 'access' then raise exception 'queue access'; end if;
  if public.academy_study141('rate',vote||'{"body":"https://example.com"}'::jsonb)->>'error' is distinct from 'moderation' then raise exception 'screen'; end if;
  if public.academy_study141('rate',vote||'{"stars":8}'::jsonb)->>'error' is distinct from 'invalid' then raise exception 'stars'; end if;
  if public.academy_study141('rate',vote)->>'ok' is distinct from 'true' then raise exception 'vote'; end if;
  x:=public.academy_study141('reviews',op);
  if x#>>'{mine,status}' is distinct from 'pending' or x->>'total' is distinct from '0' then raise exception 'pending %',x; end if;
  select jsonb_build_object('ticket',ticket) into ticket1 from academy.study141_review where player=d;
  if public.academy_study141('approve',ticket1)->>'error' is distinct from 'access' then raise exception 'unauthorized'; end if;
  perform public.academy_study141('rate',vote||'{"stars":4}'::jsonb);
  select jsonb_build_object('ticket',ticket) into ticket2 from academy.study141_review where player=d;
  perform set_config('request.jwt.claim.sub',u3::text,true);
  if public.academy_study141('approve',ticket1)->>'error' is distinct from 'access' then raise exception 'stale moderation'; end if;
  if not (public.academy_study141('queue','{}') @> jsonb_build_array(ticket2)) then raise exception 'queue'; end if;
  if public.academy_study141('approve',ticket2)->>'ok' is distinct from 'true' then raise exception 'approve'; end if;
  x:=public.academy_study141('reviews',op);
  if x->>'total' is distinct from '1' or x#>>'{items,0,handle}' is distinct from h4 or (x->>'average')::numeric is distinct from 4
    then raise exception 'review %',x; end if;
  if not (public.academy_study141('trends','{}') @> jsonb_build_array(op)) then raise exception 'trends'; end if;
  insert into academy.connections(src,dst,blocked) values(d,a,true);
  if public.academy_study141('reviews',op)->>'total' is distinct from '0' then raise exception 'review block'; end if;
  if public.academy_study141('trends','{}') @> jsonb_build_array(op) then raise exception 'trending block'; end if;
  delete from academy.connections where src=d;
  perform public.academy_study141('decline',ticket2);
  perform set_config('request.jwt.claim.sub',u4::text,true);
  if public.academy_study141('reviews',op)#>>'{mine,status}' is distinct from 'declined' then raise exception 'decline'; end if;
  perform public.academy_study141('rate',vote||'{"body":""}'::jsonb);
  if public.academy_study141('reviews',op)->>'total' is distinct from '1' then raise exception 'bare rating'; end if;
  perform public.academy_study141('withdraw',op);
  if public.academy_study141('reviews',op)->>'mine' is not null then raise exception 'withdraw'; end if;
  insert into academy.games(w,b,kind,seconds,inc,white_ms,black_ms) values(a,d,'queue',300,0,300000,300000);
  if public.academy_study141('sync',op)->>'error' is distinct from 'active' or public.academy_study141('rate',vote)->>'error' is distinct from 'active'
    then raise exception 'ongoing game'; end if;
  delete from academy.games where w=a;
  perform public.academy_study141('rate',vote||'{"body":""}'::jsonb);
  perform set_config('request.jwt.claim.sub',u1::text,true);
  perform public.academy_study140('share',op||'{"revision":4,"role":"private"}'::jsonb);
  perform set_config('request.jwt.claim.sub',u4::text,true);
  if public.academy_study141('sync',op)->>'error' is distinct from 'access' or public.academy_study141('reviews',op)->>'error' is distinct from 'access'
    or public.academy_study141('trends','{}') @> jsonb_build_array(op) then raise exception 'access revoked'; end if;
  perform set_config('request.jwt.claim.sub',u1::text,true);
  perform public.academy_study140('remove',op||'{"revision":5}'::jsonb);
  if exists(select from academy.study141_review where player=d) then raise exception 'cascade'; end if;
  raise sqlstate 'P0141';
exception when sqlstate 'P0141' then null;
end
$test$;
select 'study141 checks passed' test_result;
