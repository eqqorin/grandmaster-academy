-- CI only inside the learning244 rollback transaction. No external sender is available.
alter table auth.users add column if not exists email text;
update auth.users set email='practice'||substr(id::text,1,8)||'@example.invalid';
create table academy.adult_checks131(user_id uuid primary key,status text not null,expires_at timestamptz,changed_at timestamptz default now());
\ir ../database/campaigns265.sql
savepoint mail_tests265;
set local role authenticated;
do $$
declare u jsonb:=jsonb_build_object('owner',md5('6')::uuid); a jsonb:=jsonb_build_object('owner',md5('1')::uuid); r jsonb; tok text;
begin
 perform login244(6,'aal1');
 assert not has_function_privilege('anon','public.academy_campaigns265(text,jsonb)','execute');
 assert not has_function_privilege('authenticated','public.academy_mail_worker265(text,jsonb)','execute');
 assert not has_function_privilege('anon','public.academy_mail_worker265(text,jsonb)','execute');
 assert has_function_privilege('service_role','public.academy_mail_worker265(text,jsonb)','execute');
 assert public.academy_campaigns265('read',u) @> '{"delivery":false,"eligible":false,"topics":[]}';
 begin perform public.academy_campaigns265('read',a);assert false;exception when insufficient_privilege then null;end;
 begin perform public.academy_campaigns265('save',u||'{"topics":["start"],"zone":"UTC"}');assert false;exception when insufficient_privilege then null;end;
 assert public.academy_campaigns265('request',u)->>'pending'='true';
 assert public.academy_campaigns265('cancel',u)->>'pending'='false';
 perform public.academy_campaigns265('request',u);
 begin perform public.academy_eligibility265('read',u);assert false;exception when insufficient_privilege then null;end;
 perform login244(1,'aal1');
 begin perform public.academy_eligibility265('read',a);assert false;exception when insufficient_privilege then null;end;
 perform login244(1);
 tok:=public.academy_eligibility265('read',a)#>>'{rows,0,token}';
 assert tok is not null;
 begin perform public.academy_eligibility265('approve',a||jsonb_build_object('token',tok));assert false;exception when insufficient_privilege then null;end;
 perform public.academy_eligibility265('approve',a||jsonb_build_object('token',tok,'confirmed',true));
 perform login244(6);
 assert public.academy_campaigns265('read',u) @> '{"eligible":true,"parent":false,"topics":[]}';
 begin perform public.academy_campaigns265('save',u||'{"topics":["parent"],"zone":"UTC"}');assert false;
 exception when raise_exception then assert sqlerrm='Check email topics';end;
 begin perform public.academy_campaigns265('save',u||'{"topics":["due"],"zone":"unknown"}');assert false;
 exception when raise_exception then assert sqlerrm='Check time zone';end;
 r:=public.academy_campaigns265('save',u||'{"topics":["start","weekly","due"],"zone":"UTC"}');
 assert r @> '{"delivery":false,"topics":["start","weekly","due"]}' and not r?'token' and not r?'recipient';
end $$;
reset role;
do $$
declare who uuid:=md5('6')::uuid; payload jsonb; ticket uuid; zone265 text; address text; u jsonb:=jsonb_build_object('owner',who);
begin
 select name into strict zone265 from pg_timezone_names where extract(hour from now() at time zone name)=12 limit 1;
 update gma_next.mail_settings265 set zone=zone265 where pupil=who;
 assert public.academy_mail_worker265('take') is null;
 -- This switch is changed only in a disposable fixture. No cron or network.
 update gma_next.mail_config265 set enabled=true,activated=now();
 assert (select kind from gma_next.candidate265(who))='welcome';
 update gma_next.mail_settings265 set zone=(select name from pg_timezone_names where extract(hour from now() at time zone name)=3 limit 1) where pupil=who;
 assert public.academy_mail_worker265('take') is null;
 update gma_next.mail_settings265 set zone=zone265,intro=now()-interval '25 hours' where pupil=who;
 assert (select kind from gma_next.candidate265(who))='game';
 payload:=public.academy_mail_worker265('take');
 assert payload?'id' and not payload?'recipient';
 assert public.academy_mail_worker265('take') is null;
 select token into ticket from gma_next.mail_settings265 where pupil=who;
 assert public.academy_unsubscribe265(ticket);
 assert public.academy_mail_worker265('confirm',payload) is null;
 assert public.academy_campaigns265('read',u)->'topics'='[]';
 perform public.academy_campaigns265('save',u||jsonb_build_object('topics',jsonb_build_array('start'),'zone',zone265));
 assert public.academy_unsubscribe265(ticket);
 assert public.academy_campaigns265('read',u)->'topics'='["start"]';
 update gma_next.mail_settings265 set intro=now() where pupil=who;
 payload:=public.academy_mail_worker265('take');
 assert public.academy_mail_worker265('confirm',payload) @> '{"kind":"welcome"}';
 assert public.academy_mail_worker265('confirm',payload) is null;
 assert public.academy_mail_worker265('finish',payload||'{"state":"sent"}') @> '{"ok":true}';
 assert public.academy_mail_worker265('take') is null;
 update gma_next.mail_log265 set reserved=now()-interval '30 hours' where pupil=who;
 insert into gma_next.mail_log265(pupil,kind,source,state,reserved) values(who,'weekly','prev','sent',now()-interval '60 hours');
 assert (select count(*) from gma_next.mail_log265 where pupil=who and state='sent')=2;
 select email into address from auth.users where id=who;
 update auth.users set email='replacement@example.invalid' where id=who;
 assert public.academy_campaigns265('read',u)->'topics'='[]';
 update auth.users set email=address where id=who;
 perform login244(1);
 perform public.academy_eligibility265('revoke',jsonb_build_object('owner',md5('1')::uuid,'token',(select token from gma_next.adults265 where pupil=who)));
 assert not gma_next.adult265(who);
end $$;
rollback to mail_tests265;
\ir retention265.sql
\ir league265.sql
