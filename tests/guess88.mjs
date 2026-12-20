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
import {createInterface} from "node:readline";
await db.exec(migration("daily_guess_elo"));
const val=async(q,args=[])=>Object.values((await db.query(q,args)).rows[0])[0];
const first=await val("select id from auth.users limit 1");
const second=await val("insert into auth.users default values returning id");
const as=id=>db.exec("reset role;select set_config('test.uid','"+id+"',false);set role authenticated");
const rpc=(day=null,w=null,b=null)=>val("select public.academy_guess_elo($1,$2,$3)",[day,w,b]);
await db.exec("set role anon");
await assert.rejects(rpc(),/permission denied/);
await as(second);
await assert.rejects(rpc(),/Sign in/);
await val("select public.academy_first_profile('Two',1200)");
await as(first);
assert.equal((await rpc()).error,"unavailable");
for(const table of ["guess_games","guess_answers"])
 for(const op of ["select * from","delete from","insert into"])
  await assert.rejects(db.exec(op+" academy."+table+(op==="insert into"?" default values":"")),/permission denied/);
await db.exec("reset role");
// Offline-only fixtures. Release and integration jobs also exercise the complete private archive.
await db.exec(process.env.GUESS_SEED?readFileSync(process.env.GUESS_SEED,"utf8"):
 "insert into academy.guess_games(w,b,kind,clock,result,line) values (900,1100,'Blitz','180+2','1-0','e4 e5 Qh5 Nc6 Bc4 Nf6 Qxf7#'),(1400,1382,'Rapid','600+0','0-1','f3 e5 g4 Qh4#')");
const today=await val("select (clock_timestamp() at time zone 'UTC')::date::text");
const games=Number(await val("select count(*) from academy.guess_games"));
const yesterday=await val("select ((clock_timestamp() at time zone 'UTC')::date-1)::text");
await as(first);
const open=await rpc();
assert.equal(open.day,today);
assert.equal(open.answer,null);
assert.deepEqual(Object.keys(open).sort(),["answer","clock","day","kind","line","result","secondsLeft","stats"]);
assert(open.secondsLeft>0&&open.secondsLeft<=86400);
if(process.argv.includes("--browser")){
  console.log("ready");
  for await(const s of createInterface({input:process.stdin})){
    const args=JSON.parse(s);
    console.log(JSON.stringify(await rpc(args.challenge_day,args.white_guess,args.black_guess)));
  }
  await db.close();process.exit(0);
}
await as(second);
assert.equal((await rpc()).line,open.line);
await as(first);
for(const invalid of [[null,900,900],[today,null,900],[today,399,900],[today,900,3001]])
 await assert.rejects(rpc(...invalid),/Missing|Invalid/);
assert.equal((await rpc(yesterday,1000,1000)).error,"expired");
assert.equal((await rpc()).answer,null);
await db.exec("reset role");
const {w,b}= (await db.query("select w,b from academy.guess_games where line=$1",[open.line])).rows[0];
await db.exec("insert into academy.guess_answers select 'u:'||auth.uid(),(clock_timestamp() at time zone 'UTC')::date-n,game,1200,1200,100 from (select id game from academy.guess_games limit 1) q cross join unnest(array[1,2,4]) n");
await as(first);
assert.deepEqual((await rpc()).stats,{played:3,best:100,streak:2});
const submit=await rpc(today,w+11,b-20);
assert.deepEqual(submit.answer,{white:w,black:b,yourWhite:w+11,yourBlack:b-20,points:984});
assert.deepEqual(submit.stats,{played:4,best:984,streak:3});
assert.deepEqual((await rpc(today,w,b)).answer,submit.answer);
assert.deepEqual((await rpc()).answer,submit.answer);
await as(second);
assert.equal((await rpc()).answer,null);
assert.equal((await rpc(today,w,b)).answer.points,1000);
await db.exec("reset role");
assert.equal(await val("select rating from academy.players where handle='Two'"),1200);
await db.exec("update auth.users set email_confirmed_at=null where id=auth.uid()");
await as(second);
await assert.rejects(rpc(),/Sign in/);
await db.exec("reset role;update academy.guest_limits set hits=45 where bucket='guess88:u:"+first+"'");
await as(first);
assert.equal((await rpc()).error,"limit");
console.log("PASS",games,"games, daily privacy, member gate, stale day, limits, scoring, streak, retry, cross-account isolation and Elo unchanged");
await db.close();
