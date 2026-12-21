-- Included by beta100.sql in its disposable database. Leave its original
-- cohort, roles, fixtures and migration coverage unchanged when we finish.
savepoint before_playtest104;
alter table auth.users add column email text;
update auth.users u set email = 'player'||i||'@example.invalid'
  from generate_series(0,15) i where u.id=md5('player'||i)::uuid;
create table academy.games (
  id uuid primary key, w text, b text, rated boolean, stamp timestamptz,
  result text, moves text[]
);

-- Different runs may serve the same challenge. The verdict and position ID
-- come from the challenge service, not from fields supplied by the player.
create function public.academy_challenge(action text,run_id uuid,revision int,move_uci text)
returns jsonb language sql as $$
  select jsonb_build_object(
    'id',case when run_id=md5('retry')::uuid then md5('run1')
              else coalesce(replace(run_id::text,'-',''),'initial') end,
    'verdict',case when action='reveal' then 'solution'
                   when action<>'move' then 'open'
                   when revision<>1 then 'refresh'
                   when move_uci='e2e4' then 'solved'
                   when move_uci='d2d4' then 'continue'
                   when move_uci='a2a3' then 'miss'
                   else 'solution' end)
$$;
revoke all on function public.academy_challenge(text,uuid,int,text) from public,anon;
grant execute on function public.academy_challenge(text,uuid,int,text) to authenticated;

\ir ../supabase/migrations/202612210003_playtest104.sql

\if :{?race}
-- Leave the migration installed for the multi-connection tests.
\else
set local role anon;
do $$
begin
  assert not has_function_privilege(current_user,'public.academy_beta100(text,jsonb)','execute');
  assert not has_table_privilege(current_user,'academy_beta.applications','select,insert,update,delete');
  assert not has_table_privilege(current_user,'academy_beta.rewards','select,insert,update,delete');
  assert not has_table_privilege(current_user,'academy_beta.payments','select,insert,update,delete');
end $$;

set local role authenticated;
do $$
declare
  form constant jsonb := '{"device":"Windows","level":"Intermediate","reason":"Test casual games and puzzles."}';
  s jsonb;
  target jsonb;
begin
  assert not has_function_privilege(current_user,'academy_beta.manage100(text,jsonb)','execute');
  assert not has_function_privilege(current_user,'academy_beta.detail104(uuid,boolean)','execute');
  assert not exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='academy_beta' and c.relkind in ('r','p') and c.relname<>'cohort'
      and has_table_privilege(current_user,c.oid,'select,insert,update,delete')
  ), 'Playtest tables must be private';
  perform public.test_identity(0);
  s:=public.academy_beta100('open','{}');
  assert s @> '{"paidTest":true,"state":"open","accepted":0}'::jsonb;
  perform public.test_identity(15);
  perform public.expect_denied('apply',form||'{"consent":"yes"}'::jsonb);
  for i in 2..3 loop
    perform public.test_identity(i);
    s:=public.academy_beta100('mine','{}');
    assert s @> '{"paidTest":true,"eligible":true}'::jsonb and s->>'test' is null;
    assert not (s ?| array['entries','accepted','remaining','capacity']);
    perform public.expect_denied('apply',form);
    perform public.expect_denied('apply',form||'{"consent":"no"}'::jsonb);
    s:=public.academy_beta100('apply',form||'{"consent":"yes"}'::jsonb);
    assert s->>'status'='pending' and s->>'test' is null;
    perform public.expect_denied('challenge','{"action":"open"}');
    perform public.expect_denied('admin');
    perform public.test_identity(0);
    s:=public.academy_beta100('admin','{}');
    select jsonb_build_object('id',e->>'id') into strict target
      from jsonb_array_elements(s->'entries') e where e->>'handle'='Player'||i;
    s:=public.academy_beta100('accept',target);
    assert s @> '{"paidTest":true}'::jsonb and (s->>'accepted')::int=i-1;
    assert position('@example.invalid' in s::text)=0;
    perform public.expect_denied('approve_reward',target);
    perform public.expect_denied('begin_payout',target);
    perform public.test_identity(i);
    s:=public.academy_beta100('mine','{}');
    assert s @> '{"status":"accepted","test":{"stage":"active","game":false,"review":false,"puzzles":0,"title":null}}'::jsonb;
    assert s#>>'{test,email}'='player'||i||'@example.invalid';
  end loop;
end $$;

-- Invalid examples are the only games on file at this point.
reset role;
insert into academy.games
select md5(k)::uuid,'u:'||md5('player'||w)::uuid,'u:'||md5('player'||b)::uuid,
       rated,stamp,result,moves from (values
  ('before',2,4,false,now()-interval '1 day','1-0',array['e2e4']),
  ('rated',2,4,true,clock_timestamp(),'0-1',array['e2e4']),
  ('unclassified',2,4,null,clock_timestamp(),'0-1',array['e2e4']),
  ('self',2,2,false,clock_timestamp(),'0-1',array['e2e4']),
  ('other',4,5,false,clock_timestamp(),'1-0',array['e2e4']),
  ('cancel',2,4,false,clock_timestamp(),'cancelled',array['e2e4']),
  ('live',2,4,false,clock_timestamp(),null,array['e2e4']),
  ('empty',2,4,false,clock_timestamp(),'1-0',array[]::text[])
) as g(k,w,b,rated,stamp,result,moves);
set local role authenticated;
do $$
declare k text;
begin
  perform public.test_identity(2);
  foreach k in array array['before','rated','unclassified','self','other','cancel','live','empty','missing'] loop
    assert public.academy_beta100('review',jsonb_build_object('id',md5(k)::uuid))='{}'::jsonb;
  end loop;
  assert public.academy_beta100('mine','{}')->'test' @> '{"game":false,"review":false}'::jsonb;
end $$;

reset role;
insert into academy.games
select md5('match'||i)::uuid,
       'u:'||md5(case i when 2 then 'player2' else 'player4' end)::uuid,
       'u:'||md5(case i when 2 then 'player4' else 'player3' end)::uuid,
       false,clock_timestamp(),case i when 2 then '0-1' else '1/2-1/2' end,
       array['e2e4','e7e5','g1f3','b8c6'] from generate_series(2,3) i;

set local role authenticated;
do $$
declare
  s jsonb;
  target jsonb;
  receipt jsonb;
  details jsonb;
  task jsonb;
  own_game jsonb;
  move jsonb;
  email text;
  title text;
begin
  for i in 2..3 loop
    email:='player'||i||'@example.invalid';
    title:=case i when 2 then 'First Knight' else 'Royal Scout' end;
    details:=jsonb_build_object('email',email,'confirm',true,'title',title,
        'feedback','I had trouble finding the review from the home screen.');
    own_game:=jsonb_build_object('id',md5('match'||i)::uuid);
    perform public.test_identity(i);
    assert public.academy_beta100('review',jsonb_build_object('id',md5('match'||(5-i))::uuid))='{}'::jsonb;
    assert public.academy_beta100('mine','{}')->'test' @> '{"game":true,"review":false,"puzzles":0}'::jsonb;
    perform public.expect_denied('feedback',details);
    if i=2 then
      assert public.academy_beta100('review',own_game)='{}'::jsonb;
      assert public.academy_beta100('mine','{}')#>>'{test,review}'='true';
    end if;
    s:=public.academy_beta100('challenge','{"action":"open"}');
    assert s @> '{"playtestCount":0}'::jsonb;
    move:=jsonb_build_object('action','move','run_id',md5('stale')::uuid,'revision',0,'move_uci','e2e4');
    s:=public.academy_beta100('challenge',move);
    assert s @> '{"verdict":"refresh","playtestCount":0}'::jsonb;
    s:=public.academy_beta100('challenge',move||'{"revision":1,"move_uci":"h2h3"}'::jsonb);
    assert s @> '{"verdict":"solution","playtestCount":0}'::jsonb;
    s:=public.academy_beta100('challenge',jsonb_build_object('action','reveal','run_id',md5('peek')::uuid,'revision',1));
    assert s @> '{"verdict":"solution","playtestCount":0}'::jsonb;
    for j in 1..5 loop
      move:=jsonb_build_object('action','move','run_id',md5('run'||j)::uuid,'revision',1,
        'move_uci',case j when 2 then 'a2a3' when 3 then 'd2d4' else 'e2e4' end);
      s:=public.academy_beta100('challenge',move);
      assert (s->>'playtestCount')::int=j;
      if j=1 then
        s:=public.academy_beta100('challenge',move||jsonb_build_object('run_id',md5('retry')::uuid));
        assert s @> '{"playtestCount":1}'::jsonb, 'A repeated position must count only once';
      elsif j=4 then
        perform public.expect_denied('feedback',details);
      end if;
    end loop;
    s:=public.academy_beta100('challenge',move||jsonb_build_object('run_id',md5('run6')::uuid));
    assert s @> '{"playtestCount":5}'::jsonb;
    if i=3 then
      perform public.expect_denied('feedback',details);
      assert public.academy_beta100('review',own_game)='{}'::jsonb;
    end if;
    assert public.academy_beta100('mine','{}')->'test' @> '{"game":true,"review":true,"puzzles":5}'::jsonb;
    perform public.expect_denied('feedback',details||'{"email":"another@example.invalid"}'::jsonb);
    perform public.expect_denied('feedback',details||'{"confirm":false}'::jsonb);
    perform public.expect_denied('feedback',details||'{"title":"Other"}'::jsonb);
    perform public.expect_denied('feedback',details||'{"feedback":"Too short"}'::jsonb);
    perform public.expect_denied('feedback',details||jsonb_build_object('feedback',repeat('x',1001)));
    s:=public.academy_beta100('feedback',details);
    assert s#>>'{test,stage}'='review';
    perform public.expect_denied('feedback',details);

    perform public.test_identity(0);
    s:=public.academy_beta100('admin','{}');
    select jsonb_build_object('id',e->>'id'),e->'test' into strict target,task
      from jsonb_array_elements(s->'entries') e where e->>'handle'='Player'||i;
    assert task->>'title'=title and task->>'feedback'=details->>'feedback';
    assert position(email in s::text)=0;
    receipt:=target||'{"reference":"PAYTEST001","confirm":true}'::jsonb;
    perform public.expect_denied('begin_payout',target);
    perform public.expect_denied('record_paid',receipt);
    perform public.test_identity(4);
    assert public.academy_beta100('mine','{}')->>'test' is null;
    perform public.expect_denied('approve_reward',target);
    perform public.test_identity(0);
    s:=public.academy_beta100('approve_reward',target);
    assert s->'entries' @> jsonb_build_array(target||'{"test":{"stage":"ready"}}'::jsonb);
    assert position(email in s::text)=0;
    perform public.expect_denied('approve_reward',target);
    perform public.expect_denied('record_paid',receipt);
    perform public.test_identity(i);
    perform public.expect_denied('begin_payout',target);
    perform public.test_identity(0);
    s:=public.academy_beta100('begin_payout',target);
    assert s->'entries' @> jsonb_build_array(target||'{"test":{"stage":"sending"}}'::jsonb);
    assert position(email in s::text)>0;
    perform public.expect_denied('begin_payout',target);
    perform public.test_identity(i);
    perform public.expect_denied('record_paid',receipt);
    -- A different signed-in player can see the awarded title only after
    -- payment. A public profile lookup must not disclose private test data.
    perform public.test_identity(4);
    assert public.academy_beta100('title',jsonb_build_object('handle','Player'||i))='{"title":null}'::jsonb;
    perform public.test_identity(0);
    perform public.expect_denied('record_paid',receipt||'{"confirm":false}'::jsonb);
    perform public.expect_denied('record_paid',receipt||'{"reference":"short"}'::jsonb);
    perform public.expect_denied('record_paid',receipt||'{"reference":"PAY-TEST-001"}'::jsonb);
    perform public.expect_denied('record_paid',receipt||jsonb_build_object('reference',repeat('X',33)));
    if i=3 then
      perform public.expect_denied('record_paid',receipt);
      perform public.expect_denied('record_paid',receipt||'{"reference":"paytest001"}'::jsonb);
      receipt:=receipt||'{"reference":"PAYTEST002"}'::jsonb;
    end if;
    s:=public.academy_beta100('record_paid',receipt);
    assert s->'entries' @> jsonb_build_array(target||'{"test":{"stage":"paid"}}'::jsonb);
    assert position(email in s::text)=0;
    assert position((receipt->>'reference') in s::text)>0;
    perform public.expect_denied('record_paid',receipt);
    perform public.test_identity(i);
    s:=public.academy_beta100('mine','{}');
    assert s#>>'{test,stage}'='paid' and s#>>'{test,title}'=title;
    assert position((receipt->>'reference') in s::text)=0;
    assert not (s ?| array['entries','accepted','remaining','capacity']);
    assert public.academy_beta100('title','{}')=jsonb_build_object('title',title);
    perform public.test_identity(4);
    assert public.academy_beta100('title',jsonb_build_object('handle','Player'||i))=jsonb_build_object('title',title);
  end loop;
  assert public.academy_beta100('title','{"handle":"Player3"}')='{"title":"Royal Scout"}'::jsonb;
  assert public.academy_beta100('title','{"handle":"Unknown"}')='{"title":null}'::jsonb;
end $$;
reset role;
-- Payment records and totals survive account deletion. A transfer already
-- started can be reconciled later without re-exposing the player's email.
delete from auth.sessions where user_id=md5('player2')::uuid;
delete from auth.users where id=md5('player2')::uuid;
insert into academy_beta.payments(application_id,recipient_key)
  values(md5('closed')::uuid,sha256(convert_to('closed@example.invalid','UTF8')));
set local role authenticated;
do $$
declare result jsonb; args jsonb;
begin
  perform public.test_identity(0);
  result:=public.academy_beta100('admin');
  assert result->>'paidCount'='2';
  assert position('player2@example.invalid' in result::text)=0;
  assert result->'entries' @> '[{"test":{"closedAccount":true,"stage":"sending"}}]'::jsonb;
  args:=jsonb_build_object('id',md5('closed')::uuid,'reference','CLOSED123','confirm',true);
  perform public.test_identity(4);
  perform public.expect_denied('record_paid',args);
  perform public.test_identity(0);
  result:=public.academy_beta100('record_paid',args);
  assert result->>'paidCount'='3';
  perform public.expect_denied('record_paid',args);
  perform public.expect_denied('record_paid',args||jsonb_build_object('id',gen_random_uuid(),'reference','UNKNOWN123'));
end $$;
reset role;
rollback to savepoint before_playtest104;
release savepoint before_playtest104;
\endif
