-- Supabase Vault, pg_net and pg_cron are enabled for the Academy.
-- A queued HTTP request carries only a single-use random wake-up ticket.
-- The worker must also authenticate with its server-side service credential.
create table academy_push.wakes(
 token uuid primary key, created timestamptz not null default now(), request_id bigint
);
alter table academy_push.wakes enable row level security;
revoke all on academy_push.wakes from public,anon,authenticated;

create or replace function academy_push.wake() returns void
 language plpgsql security definer set search_path='' as $$
declare ticket uuid:=gen_random_uuid(); request bigint;
begin
 if current_setting('academy.push_woke',true)='yes' then return;end if;
 insert into academy_push.wakes(token) values(ticket);
 select net.http_post(
  url:='https://oernkxmknkwxsiibtqbn.supabase.co/functions/v1/academy-push',
  headers:=jsonb_build_object('Content-Type','application/json','x-academy-wake',ticket),
  body:='{}'::jsonb,timeout_milliseconds:=30000) into request;
 update academy_push.wakes set request_id=request where token=ticket;
 perform set_config('academy.push_woke','yes',true);
exception when others then raise warning 'Push will retry on next tick (%)',sqlstate;
end $$;
revoke all on function academy_push.wake() from public,anon,authenticated;

create function academy_push.dispatch118(op text,payload jsonb) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare
 pub text; priv text; items jsonb;
begin
 if op='claim' then
   delete from academy_push.wakes where token=(payload->>'token')::uuid and created>now()-interval '90 seconds';
   if not found then return '{"denied":true}';end if;
   select public_key into pub from academy_push.config;
   if pub is null then return '{"setup":true}';end if;
   select decrypted_secret into priv from vault.decrypted_secrets where name='academy_webpush118';
   if priv is null then raise exception 'Push signing key unavailable';end if;
   items:=academy_push.take118();
   return jsonb_build_object('publicKey',pub,'privateKey',priv,'items',items);
 elsif op='initialize' then
   select public_key into pub from academy_push.config for update;
   if pub is null then
     if coalesce(payload->>'publicKey','') !~ '^B[A-Za-z0-9_-]{86}$'
       or coalesce(payload->>'privateKey','') !~ '^[A-Za-z0-9_-]{43}$' then raise invalid_parameter_value;end if;
     perform vault.create_secret(payload->>'privateKey','academy_webpush118','Web Push application server key');
     update academy_push.config set public_key=payload->>'publicKey';
   end if;
   return '{"ready":true}';
 elsif op='finish' then
   perform academy_push.finish118(payload->'results');
   if exists(select from academy_push.outbox where available<=now()) then perform academy_push.wake();end if;
   return '{"ok":true}';
 end if;
 raise invalid_parameter_value;
end $$;
create function public.academy_dispatch118(op text,payload jsonb) returns jsonb
 language sql security invoker set search_path='' as $$ select academy_push.dispatch118(op,payload) $$;
revoke all on function public.academy_dispatch118(text,jsonb),academy_push.dispatch118(text,jsonb) from public,anon,authenticated;
grant usage on schema academy_push to service_role;
grant execute on function public.academy_dispatch118(text,jsonb),academy_push.dispatch118(text,jsonb) to service_role;

create function academy_push.tick118() returns void language plpgsql set search_path='' as $$
begin
 delete from academy_push.wakes where created<now()-interval '2 minutes';
 delete from academy_push.outbox where created<now()-interval '2 days';
 begin
   perform academy_push.scheduled();
 exception when others then raise warning 'Scheduled push check failed (%)',sqlstate;
 end;
 if exists(select from academy_push.outbox where available<=now())
   then perform academy_push.wake();end if;
end $$;
revoke all on function academy_push.tick118() from public,anon,authenticated;
select cron.schedule('academy-push118','* * * * *','select academy_push.tick118()');
notify pgrst,'reload schema';
