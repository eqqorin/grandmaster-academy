import {PGlite} from "@electric-sql/pglite";
import {readFileSync,readdirSync} from "node:fs";
import assert from "node:assert/strict";
const db=new PGlite();
const dir="supabase/migrations/";
const migration=end=>readFileSync(dir+readdirSync(dir).find(p=>p.endsWith("_"+end+".sql")),"utf8");
const fixture=readFileSync("tests/clocks.mjs","utf8").split("await db.exec(\x60")[1].split("\x60);")[0];
await db.exec(fixture);
await db.exec("alter table auth.users add column is_anonymous boolean default false;create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;");
await db.exec(migration("guest_limits").split("create function public.guest_budget")[0]);
await db.exec(migration("membership_and_activity").split("-- Keep older clients")[0]);
await db.exec("alter table academy.players add column created_at timestamptz default clock_timestamp();create table academy.dashboard_admins(user_id uuid primary key);"+migration("rush").split("create table academy.rush_runs")[0]);
await db.exec(migration("adaptive_daily_challenge"));
const val=async(q,args=[])=>Object.values((await db.query(q,args)).rows[0])[0];
const first=await val("select id from auth.users limit 1");
// Backfill skips anonymous, unverified and guest profiles, even if they have handles.
await db.exec("with u as(insert into auth.users(is_anonymous,email_confirmed_at) values(true,now()),(false,null) returning id) insert into academy.players(id,handle) select 'u:'||id,id::text from u;insert into academy.players(id,handle) values('g:test','Guest')");
await db.exec(migration("early_member_titles"));
assert.equal(await val("select count(*)::int from academy.early_members"),1);
assert.equal(await val("select player from academy.early_members where slot=1"),"u:"+first);
const user=await val("insert into auth.users default values returning id");
await db.exec("select set_config('test.uid','"+user+"',false);set role authenticated");
const register=name=>val("select public.academy_first_profile($1,800)",[name]);
assert.equal(await register("One"),false);
assert.equal(await register("Two"),true);
assert.equal(await register("Retry"),false);
const mine=await val("select public.academy_card()");
assert.equal(mine.earlyTitle,"founder");
assert.equal(mine.clean,0);
assert.equal(mine.badge,"");
assert.equal((await val("select public.academy_card(username=>'One')")).earlyTitle,"founder");
await assert.rejects(val("select public.academy_card(action=>'save',title_key=>'founder',expected=>0)"),/Unavailable/);
for(const role of ["anon","authenticated","service_role"]){
  await db.exec("reset role;set role "+role);
  for(const q of ["select * from academy.early_members","insert into academy.early_members(slot) values(42)","update academy.early_members set slot=42","delete from academy.early_members"])
    await assert.rejects(db.exec(q),/permission denied/);
}
await db.exec("reset role");
const many=n=>"with u as(insert into auth.users(id) select gen_random_uuid() from generate_series(1,"+n+") returning id) insert into academy.players(id,handle) select 'u:'||id,id::text from u";
await db.exec("begin;"+many(1)+";rollback;");
await db.exec(many(98));
assert.equal(await val("select max(slot) from academy.early_members"),100);
await db.exec("delete from academy.players where id=(select player from academy.early_members where slot=100)");
assert.equal(await val("select player from academy.early_members where slot=100"),null);
await db.exec(many(901));
for(const [n,title] of [[100,"founder"],[101,"pioneer"],[500,"pioneer"],[501,"generation"],[1000,"generation"]])
 assert.equal(await val("select title from academy.early_members where slot=$1",[n]),title);
assert.equal(await val("select count(*)::int from academy.early_members"),1000);
assert.equal(await val("select count(*)::int from academy.players p join auth.users u on p.id='u:'||u.id where u.email_confirmed_at is not null and not u.is_anonymous and not exists(select from academy.early_members where player=p.id)"),1);
assert.equal(await val("select rating from academy.players where handle='Two'"),800);
await db.close();
console.log("PASS verified backfill, three title boundaries, rollbacks, deletion, 1001 cap, restricted grants, cosmetics only");
