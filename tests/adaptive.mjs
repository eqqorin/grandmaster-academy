import {PGlite} from "@electric-sql/pglite";
import {readFileSync,readdirSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createInterface} from "node:readline";
import assert from "node:assert/strict";
import {Chess} from "../assets/chess.mjs";
const db=new PGlite();
const dir="supabase/migrations/";
const migration=end=>readFileSync(dir+readdirSync(dir).find(p=>p.endsWith("_"+end+".sql")),"utf8");
const fixture=readFileSync("tests/clocks.mjs","utf8").split("await db.exec(\x60")[1].split("\x60);")[0];
await db.exec(fixture);
await db.exec("alter table auth.users add column is_anonymous boolean default false;create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;");
await db.exec(migration("guest_limits").split("create function public.guest_budget")[0]);
await db.exec(migration("membership_and_activity").split("-- Keep older clients")[0]);
await db.exec("create table academy.dashboard_admins(user_id uuid primary key);"+migration("rush").split("create table academy.rush_runs")[0]);
await db.exec(execFileSync("node",["tools/rush-bank.mjs"],{encoding:"utf8",maxBuffer:2000000}));
const sql=migration("adaptive_daily_challenge");
await db.exec(sql);
await db.exec("alter table academy.players add column created_at timestamptz default clock_timestamp()");
await db.exec(migration("early_member_titles"));
const val=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const as=async id=>db.exec("reset role;select set_config('test.uid','"+id+"',false); set role authenticated");
async function register(handle,elo){
  await db.exec("reset role");
  const id=await val("insert into auth.users default values returning id");
  await as(id);
  assert.equal(await val("select public.academy_first_profile($1,$2)",[handle,elo]),true);
  return id;
}
const call=(name,args={})=>{
  assert.ok(["academy_card","academy_challenge"].includes(name));
  const keys=Object.keys(args);
  assert.ok(keys.every(k=>/^[a-z_]+$/.test(k)));
  return val("select public."+name+"("+keys.map((k,i)=>k+"=>$"+(i+1)).join(",")+")",Object.values(args));
};
const play=(action="open",state={},move_uci)=>call("academy_challenge",{action,run_id:state.ticket??null,revision:state.seq??null,move_uci:move_uci??null});
const card=(args={})=>call("academy_card",args);
const data=JSON.parse(readFileSync("assets/problems.json"));
const line=id=>data.find(row=>row[0]===id)[2];
const a=await register("Member",400);
if(process.argv.includes("--browser")){
  console.log("ready");
  for await (const s of createInterface({input:process.stdin})){
    try{
      const [name,args]=JSON.parse(s);
      console.log(JSON.stringify(await call(name,args)));
    }catch(e){console.log(JSON.stringify({failure:e.message}));}
  }
  await db.close();
  process.exit(0);
}
const refs=JSON.parse(sql.split("mates constant jsonb:='")[1].split("'")[0]);
let count=0;
for(const [id,fen,moves] of data){
  const g=new Chess(fen);
  assert.ok(moves.length%2);
  for(const m of moves.slice(0,-1)){
    assert.equal(g.moves().some(s=>s.endsWith("#")) && g.turn()===fen.split(" ")[1],false);
    g.move(m);
  }
  const alt=g.moves({verbose:true}).filter(m=>m.san.endsWith("#")&&m.lan!==moves.at(-1)).map(m=>m.lan);
  assert.deepEqual(alt,refs[id]||[]);
  count+=alt.length;
  g.move(moves.at(-1));
}
console.log("PASS",data.length,"legal solutions and",count,"additional checkmates");
await db.exec("reset role;set role anon");
await assert.rejects(play(),/permission denied/);
await assert.rejects(card(),/permission denied/);
await db.exec("reset role");
const no=await val("insert into auth.users default values returning id");
await as(no);
assert.equal(await val("select public.academy_first_profile('mEMBER',400)"),false);
await assert.rejects(play(),/Sign in/);
await assert.rejects(card(),/Sign in/);
await db.exec("reset role");
await assert.rejects(db.exec("update academy.players set handle='member' where handle='Member'"),/permanent/);
await assert.rejects(db.exec("update academy.players set handle='Other' where handle='Member'"),/permanent/);
await db.exec("update academy.players set rating=rating where handle='Member'");
const b=await register("Other",1600);
const high=await play();
assert.equal(high.rating,1600);
assert.ok(Math.abs(high.difficulty-1600)<160);
await as(a);
await assert.rejects(db.exec("update academy.challenge_progress set elo=9000"),/permission denied/);
await assert.rejects(db.exec("select * from academy.profile_cards"),/permission denied/);
console.log("PASS case-insensitive uniqueness, permanent names, anonymous and direct access denied");
const low=await play();
assert.equal(low.rating,400);
assert.ok(low.difficulty<800);
assert.deepEqual(low.path,[]);
assert.deepEqual(low,await play());
assert.equal((await play('move',high,line(high.id)[0])).verdict,"refresh");
assert.equal((await play("next",low)).ticket,low.ticket);
let miss=await play("move",low,"a1a1");
assert.equal(miss.attempts,1);
assert.equal((await play("move",low,line(low.id)[0])).seq,miss.seq);
async function solve(s){
  for(let m of line(s.id).filter((x,i)=>i%2===0))s=await play("move",s,m);
  assert.ok(s.done);
  return s;
}
const one=await solve(miss);
assert.ok(one.rating>400&&one.streak===1&&one.solved===1&&one.clean===0);
assert.equal((await solve({...miss,seq:one.seq-1})).solved,1);
let second=await play("next",one);
assert.notEqual(second.id,one.id);
assert.equal(second.rating,one.rating);
assert.equal((await play("next",one)).ticket,second.ticket);
second=await solve(second);
assert.equal(second.clean,1);
assert.equal(second.streak,1);
let third=await play("hint",await play("next",second));
assert.equal(third.hint,line(third.id)[0].slice(0,2));
third=await solve(third);
assert.equal(third.rating,second.rating);
assert.equal(third.solved,2);
await db.exec("reset role;update academy.challenge_progress set day=day-1,last_win=last_win-1 where player='u:"+a+"'");
await as(a);
let fresh=await play("next",third);
assert.equal(fresh.ordinal,1);
assert.notEqual(fresh.ticket,third.ticket);
fresh=await solve(fresh);
assert.equal(fresh.streak,2);
const ids=new Set([one.id,second.id,third.id,fresh.id]);
for(let i=0;i<15;i++){
  fresh=await play("next",fresh);
  assert.ok(!ids.has(fresh.id));ids.add(fresh.id);
  fresh=await play("reveal",fresh);
  assert.equal(fresh.earned,0);
  assert.deepEqual(fresh.path,line(fresh.id));
}
await db.exec("reset role");
assert.equal(await val("select rating from academy.players where handle='Member'"),400);
console.log("PASS Elo seeding and gains, stale and cross-player tickets, replay, day rollover, streak, assistance, history and match Elo isolation");
const featured=Object.keys(refs)[0];
await db.exec("update academy.challenge_progress set puzzle='"+featured+"',path='{}',done=false,assisted=false where player='u:"+b+"'");
await as(b);
let alt=await play();
for(const m of [...line(alt.id).slice(0,-1).filter((x,i)=>i%2===0),refs[alt.id][0]])alt=await play("move",alt,m);
assert.ok(alt.done&&alt.earned>0);
assert.equal((await card()).name,"Other");
await assert.rejects(card({action:"save",username:"Member",expected:0}),/Owner only/);
await assert.rejects(card({action:"hold",username:"Member"}),/Moderator/);
await assert.rejects(card({action:"save",face:"display",expected:0}),/Unavailable/);
await assert.rejects(card({action:"save",title_key:"grandmaster",expected:0}),/Unavailable/);
await assert.rejects(card({action:"save",picture:"<svg>",expected:0}),/Bad encoding/);
await assert.rejects(card({action:"save",picture:"QUJD",expected:0}),/Bad picture/);
await assert.rejects(card({action:"save",about:"z".repeat(241),expected:0}),/Invalid/);
const save=await card({action:"save",about:"<b>test</b>",face:"mono",title_key:"scout",expected:0});
assert.equal(save.badge,"scout");
assert.equal((await card({action:"save",expected:0})).error,"conflict");
await as(a);
const other=await card({username:"OTHER"});
assert.ok(!other.mine&&other.bio===save.bio&&other.clean===null);
await db.exec("reset role;insert into academy.dashboard_admins values('"+a+"');update academy.challenge_progress set clean=100 where player='u:"+a+"'");
await as(a);
assert.equal((await card({action:"save",title_key:"grandmaster",face:"display",expected:0})).badge,"grandmaster");
assert.equal((await card({action:"hold",username:"Other"})).bio,"");
await as(b);
assert.equal((await card({action:"save",expected:2})).error,"conflict");
await db.exec("reset role;update auth.users set email_confirmed_at=null where id='"+b+"'");
await as(b);
await assert.rejects(card(),/Sign in/);
await assert.rejects(play(),/Sign in/);
console.log("PASS alternative mate, profile ownership, reward gates, validation, edit races, moderation and revoked membership");
await db.close();
