// Disposable PostgreSQL. Stub only Supabase identity, staff and cron services.
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002';
const admin='00000000-0000-4000-8000-000000000003';
await db.exec(`
  create role anon;
  create role authenticated;
  create schema auth;
  create schema gma_access;
  create schema cron;
  create table auth.users (id uuid primary key,is_anonymous boolean);
  insert into auth.users values ('${a}',true),('${b}',false),('${admin}',false);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('app.uid',true),'')::uuid $$;
  create function gma_access.valid_user() returns boolean language sql stable as $$
    select current_setting('app.valid',true)='yes' $$;
  create function gma_access.record_admin() returns boolean language sql stable as $$
    select auth.uid()='${admin}'::uuid $$;
  grant usage on schema auth,gma_access to authenticated,anon;
  create table cron.jobs(sql text);
  create function cron.schedule(text,text,text) returns void language sql as $$
    insert into cron.jobs values($3) $$;
`);
const migration=readFileSync('supabase/migrations/20261225110051_public_support_and_first_medal.sql','utf8');
await db.exec(migration);
const assume=(role,id='',valid='no')=>db.exec(`reset role;set app.uid='${id}';set app.valid='${valid}';set role ${role}`);
const post=(id='null',msg='Help with f7')=>db.exec(`insert into public.support_tickets(user_id,category,message,page_url)
 values (${id},'General Feedback','${msg}','https://gmacademy.app/about/')`);
const read=async table=>(await db.query('select * from public.'+table)).rows;
const medal=()=>db.exec("insert into public.first_mates(solution) values ('h5f7') on conflict do nothing");
try{
  await assume('anon');
  await post();
  await assert.rejects(read('support_tickets'),/permission denied/);
  await assert.rejects(post("'"+b+"'"),/row-level security/);
  await assert.rejects(post('null','  '),/check constraint/);
  await assert.rejects(medal(),/permission denied/);
  await assume('authenticated',a);
  await post("'"+a+"'");
  await assert.rejects(post(),/row-level security/);
  await assert.rejects(post("'"+b+"'"),/row-level security/);
  assert.equal((await read('support_tickets')).length,0);
  await medal();await medal();
  assert.equal((await read('first_mates')).length,1);
  await assume('authenticated',b,'yes');
  assert.equal((await read('first_mates')).length,0);
  await medal();await post("'"+b+"'");
  assert.equal((await read('support_tickets')).length,0);
  await assert.rejects(db.exec('delete from public.support_tickets'),/permission denied/);
  await assert.rejects(db.exec("update public.support_tickets set message='changed'"),/permission denied/);
  await assert.rejects(db.exec("insert into public.first_mates(solution) values('e2e4')"),/check constraint/);
  await assume('authenticated',admin);
  assert.equal((await read('support_tickets')).length,0);
  await assume('authenticated',admin,'yes');
  assert.equal((await read('support_tickets')).length,3);
  assert.equal((await read('first_mates')).length,0);
  await db.exec("reset role;update public.first_mates set solved_at=now()-interval '31 days';update public.support_tickets set created_at=now()-interval '91 days' where user_id is null");
  await db.exec((await db.query('select sql from cron.jobs')).rows[0].sql);
  assert.equal((await read('support_tickets')).length,2);
  assert.deepEqual((await read('first_mates')).map(x=>x.user_id),[b]);
  console.log('PASS ticket roles, author binding, expired staff session, medal ownership, retries and retention');
}finally{await db.close()}
