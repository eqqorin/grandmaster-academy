import {PGlite} from "@electric-sql/pglite";
import {readFileSync,readdirSync} from "node:fs";
import assert from "node:assert/strict";
import {createInterface} from "node:readline";
const db=new PGlite(),dir="supabase/migrations/";
const migration=end=>readFileSync(dir+readdirSync(dir).find(p=>p.endsWith("_"+end+".sql")),"utf8");
const fixture=readFileSync("tests/clocks.mjs","utf8").split("await db.exec(\x60")[1].split("\x60);")[0];
await db.exec(fixture);
await db.exec("alter table auth.users add column is_anonymous boolean default false;create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;");
await db.exec(migration("guest_limits").split("create function public.guest_budget")[0]);
await db.exec(migration("membership_and_activity").split("-- Keep older clients")[0]);
await db.exec(migration("clocks"));
await db.exec(migration("personal_game_archive"));
const val=async(q,p=[])=>Object.values((await db.query(q,p)).rows[0])[0];
const a=await val("select id from academy.players limit 1");
for(const handle of ["West","North"]){
  await db.query("with u as (insert into auth.users default values returning id) insert into academy.players select 'u:'||id, $1, 800 from u",[handle]);
}
const [b,c]=(await db.query("select id from academy.players where id<>$1 order by handle desc",[a])).rows.map(row=>row.id);
await db.query("insert into academy.games(w,b,rated,kind,result,reason,stamp,seconds,inc,delta,moves) select $1,$2,true,'friend','0-1','Checkmate',now()-n*interval '1 hour',600,0,-4,array['f2f3','e7e5','g2g4','d8h4'] from generate_series(1,43)n",[a,b]);
await db.query("insert into academy.games(w,b,rated,kind,result,reason,stamp,seconds,inc,delta,moves) values ($1,$2,true,'queue','0-1','Resignation',now(),180,0,-7,array['e2e4','e7e5']),($1,$3,false,'friend','1-0','Resignation',now(),60,0,0,array['d2d4']),($1,$2,true,'queue',null,null,now(),180,0,0,'{}')",[c,a,b]);
await db.query("update academy.clock_ratings set rating=628,played=43 where player=$1 and pool='Rapid'",[a]);
await db.exec("select set_config('test.uid','"+a.slice(2)+"',false);set role anon");
function journal(params={}){
 const keys=Object.keys(params);
 assert.ok(keys.every(k=>/^[a-z_]+$/.test(k)));
 return val("select public.academy_game_log("+keys.map((k,i)=>k+"=>$"+(i+1)).join(",")+")",Object.values(params));
}
await assert.rejects(journal(),/permission denied/);
await db.exec("reset role;set role authenticated");
const log=await journal();
assert.equal(log.games.length,40);assert.equal(log.more,true);
assert.equal(log.trends.Rapid.points.length,40);assert.equal(log.trends.Rapid.points.at(-1).rating,628);
assert.equal(log.trends.Rapid.points[0].rating,784);
assert.equal(log.games[0].change,7);
const last=log.games.at(-1);
const tail=await journal({before_time:last.stamp,before_id:last.id});
assert.equal(tail.games.length,4);assert.equal(tail.more,false);
assert.equal(new Set([...log.games,...tail.games].map(x=>x.id)).size,44);
assert.equal((await journal({pace:"Blitz",seat:"b",mode:"rated",outcome:"W",opponent_name:"ort"})).games.length,1);
assert.equal((await journal({mode:"casual"})).games.length,0);
assert.equal((await journal({opponent_name:"%"})).games.length,0);
assert.equal((await journal({since_day:"2099-01-01"})).games.length,0);
await assert.rejects(journal({seat:"xx"}),/Invalid filters/);
await assert.rejects(db.exec("select * from academy.games"),/permission denied/);
if(process.argv.includes("--browser")){
 console.log("ready");
 for await(const l of createInterface({input:process.stdin}))console.log(JSON.stringify(await journal(JSON.parse(l))));
}else{
 await db.exec("reset role;update auth.users set email_confirmed_at=null where id=auth.uid();set role authenticated");
 await assert.rejects(journal(),/Sign in/);
 console.log("PASS private archive, participant isolation, unverified rejection, filters, cursor and separate clock ratings");
}
await db.close();
