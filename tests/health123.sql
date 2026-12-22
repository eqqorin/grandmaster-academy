-- Included by perks117.sql in the same disposable transaction.
reset role;
create table academy.dashboard_admins(user_id uuid primary key);
insert into academy.dashboard_admins values(md5('10')::uuid);
\ir ../supabase/migrations/202612210023_showcase_health123.sql

set local role authenticated;
do $$
declare
  x jsonb; item jsonb; i integer;
  packet jsonb:='{"rows":[{"area":"play","metric":"rpc","count":2,"ms":500,"peak":300},
    {"area":"play","metric":"rpc","count":1,"ms":100,"peak":100}]}';
begin
  assert not has_function_privilege('anon','public.academy_health123(text,jsonb)','execute');
  assert not has_table_privilege('authenticated','academy.metrics123','select,insert,update,delete');
  assert not has_table_privilege('authenticated','academy.showcase123','select,insert,update,delete');
  perform public.as115(7);
  assert public.academy_rewards115('style','{"color":48,"font":3}')->>'error'='invalid';
  assert public.academy_rewards115('style','{"color":47,"font":"red"}')->>'error'='invalid';
  assert public.academy_rewards115('style','{"color":47,"font":6}')->>'error'='invalid';
  x:=public.academy_rewards115('style','{"color":47,"font":5}');
  assert x->'items' @> '[{"id":"shorts","label":"Daily Sprint puzzles solved"}]';
  assert x @> '{"style":{"color":47,"font":5},"frame":"diamond117"}',x;
  assert public.academy_rewards115('showcase','{"ids":["bogus"]}')->>'error'='locked';
  assert public.academy_rewards115('showcase','{"ids":["veteran"]}')->>'error'='locked';
  assert public.academy_rewards115('showcase','{"ids":["arrival","arrival"]}')->>'error'='invalid';
  assert public.academy_rewards115('showcase','{"ids":["a","b","c","d"]}')->>'error'='invalid';
  x:=public.academy_rewards115('showcase','{"ids":["diamond117","arrival","bronze117"]}');
  assert x#>>'{pins,0,id}'='diamond117' and x#>>'{pins,1,name}'='First Light' and x#>>'{pins,2,id}'='bronze117',x;
  perform public.as115(6);
  x:=public.academy_rewards115('show','{"handle":"rook7"}');
  assert x#>>'{style,color}'='47' and x#>>'{pins,0,id}'='diamond117' and not (x?'items'),x;
  perform public.as115(7);
  x:=public.academy_rewards115('showcase','{"ids":[]}');
  assert x @> '{"pins":[],"style":{"color":47,"font":5}}';
  begin
    perform public.academy_health123('report');
    assert false,'Only admins may request a report';
  exception when insufficient_privilege then null; end;
  assert public.academy_health123('batch',packet)='true'::jsonb;
  assert public.academy_health123('batch',jsonb_set(packet,'{rows,1,area}','"private name"'))='false'::jsonb;
  assert public.academy_health123('batch',jsonb_set(packet,'{rows,0,ms}','99999'))='false'::jsonb;
  assert public.academy_health123('batch',jsonb_set(packet,'{rows,0,stack}','"secret"'))='false'::jsonb;
  perform public.as115(10);
  assert public.academy_health123('batch',packet)='false'::jsonb;
  x:=public.academy_health123('report');
  assert jsonb_array_length(x->'rows')=1 and x->'rows'->0 @> '{"area":"play","count":3,"peak":300,"avg":200,"recent":3}',x;
end $$;
reset role;
insert into academy.connections values(public.player115(6),public.player115(7),true) on conflict(src,dst) do update set blocked=true;
select public.as115(6);
do $$ begin
  assert public.academy_rewards115('show','{"handle":"Rook7"}')->>'error'='unavailable';
end $$;
