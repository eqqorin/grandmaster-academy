-- The API role enforces safe updates, including inside SECURITY DEFINER.
-- Explicitly target the only valid row when storing the public key.
create or replace function academy_push.dispatch118(op text,payload jsonb) returns jsonb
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
     update academy_push.config set public_key=payload->>'publicKey' where singleton;
   end if;
   return '{"ready":true}';
 elsif op='finish' then
   perform academy_push.finish118(payload->'results');
   if exists(select from academy_push.outbox where available<=now()) then perform academy_push.wake();end if;
   return '{"ok":true}';
 end if;
 raise invalid_parameter_value;
end $$;
