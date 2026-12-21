// Disposable PostgreSQL and demo identities only. No calls to a live project.
import {PGlite} from "@electric-sql/pglite";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {createInterface} from "node:readline";
const db=new PGlite(),dir="supabase/migrations/";
const migration=name=>readFileSync(dir+readdirSync(dir).find(n=>n.endsWith("_"+name+".sql")),"utf8");
const fixture=readFileSync("tests/clocks.mjs","utf8").split("await db.exec(`")[1].split("`);")[0];
await db.exec(fixture);
await db.exec(`alter table auth.users add column is_anonymous boolean default false, add column banned_until timestamptz;
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
grant usage on schema academy to authenticated;
create table academy.presence(device text primary key,who text,seen timestamptz,away boolean default false);
create table academy.dashboard_admins(user_id uuid primary key);
create schema cron;
create function cron.schedule(text,text,text) returns int language sql as $$select 1$$;`);
for(const m of ["guest_limits","clocks","contact","community","activity"])await db.exec(migration(m));
const membership=migration("membership_and_activity");
await db.exec(membership.split("-- Keep older")[0]+"\nCREATE OR REPLACE FUNCTION public.academy_social"+membership.split("CREATE OR REPLACE FUNCTION public.academy_social")[1].split("revoke all on function public.academy_social")[0]);
for(const m of ["training_and_matchmaking","open_queue","member_rooms"])await db.exec(migration(m));
const first=async(s,p=[])=>Object.values((await db.query(s,p)).rows[0])[0];
const uuid=()=>crypto.randomUUID();
const users=[await first("update academy.players set handle='DemoWhite' returning id")];
for(const name of ['DemoBlack','Observer','Moderator'])users.push(await first("with u as(insert into auth.users default values returning id) insert into academy.players select 'u:'||id,$1,800 from u returning id",[name]));
const [white,black]=users;
await db.query("insert into academy.dashboard_admins values($1)",[users[3].slice(2)]);
const newGame=async(secs=300,b=black)=>first("insert into academy.games(w,b,seconds,inc,kind,white_ms,black_ms) values($1,$2,$3,0,'queue',300000,300000) returning id",[white,b,secs]);
const game=await newGame(),net="f".repeat(64);
const reset=()=>db.exec("reset role");
async function rpc(index,task,payload={},role="authenticated"){
  await reset();
  await db.query("select set_config('test.uid',$1,false)",[users[index].slice(2)]);
  await db.exec('set role '+role);
  return first("select public.academy_room96($1,$2)",[task,payload]);
}
const contact=async(index,task,payload)=>{await reset();return first("select public.academy_contact($1,$2,$3,$4)",[users[index],net,task,payload]);};
if(process.argv.includes("--browser")){
  console.log(JSON.stringify({game}));
  for await (const line of createInterface({input:process.stdin})){
    const {who,task,payload,op,finished}=JSON.parse(line);
    try{
      if(finished){await reset();await db.query("update academy.games set result='1-0',reason='Resignation' where id=$1",[game]);console.log("{}");}
      else if(op==="contact")console.log(JSON.stringify(await contact(who,task,payload)));
      else if(op==="social"){await reset();console.log(JSON.stringify(await first("select public.academy_social($1,$2,$3)",[users[who],task,payload])));}
      else console.log(JSON.stringify(await rpc(who,task,payload)));
    }catch(e){console.log(JSON.stringify({error:e.message}));}
  }
  await db.close();process.exit();
}
await assert.rejects(rpc(0,'lobby',{},'anon'),/permission denied/);
const lobby=await rpc(0,"lobby");
assert.equal(lobby.items.length,0);
assert.equal(lobby.slot,Math.floor(Date.now()/900000));
for(const table of ['lobby_lines96','voice96']){
  await assert.rejects(db.exec('select * from academy.'+table),/permission denied/);
  await assert.rejects(db.exec('delete from academy.'+table),/permission denied/);
}
for(const bad of ["is_anonymous=true","email_confirmed_at=null","banned_until=now()+interval '1 day'"]){
  await reset();await db.exec("update auth.users set "+bad);
  await assert.rejects(rpc(0,'lobby'),/Unavailable/);
  await db.exec("reset role;update auth.users set is_anonymous=false,email_confirmed_at=now(),banned_until=null");
}
const msg={nonce:uuid(),handle:"Academy Coach",body:"<b>test</b>"};
const post=(await rpc(0,'send',msg)).items[0];
assert.equal(post.handle,'DemoWhite');assert.equal(post.body,msg.body);
assert.equal((await rpc(0,'send',msg)).items.length,1);
assert.equal((await rpc(0,'send',{...msg,nonce:uuid()})).error,'slow');
await assert.rejects(rpc(0,'send',{...msg,body:'z'.repeat(281)}),/Invalid/);
await assert.rejects(rpc(1,'remove',{id:post.id}),/Unavailable/);
await assert.rejects(rpc(0,'report',{id:post.id}),/Unavailable/);
assert.equal((await rpc(1,'report',{id:post.id,body:'fake'})).items.length,0);
assert.ok((await contact(3,"inbox",{})).items[0].body.endsWith(msg.body));
assert.equal((await rpc(3,'remove',{id:post.id})).items.length,0);
assert.equal((await rpc(0,'send',msg)).items.length,0);
console.log("PASS verified members only, private tables, server identity, quarter-hour slot, retry, throttle, report and removal");
await reset();
const daily=await newGame(86400),empty=await newGame(300,null);
const a={id:game,tab:uuid()}, b={id:game,tab:uuid()};
for(const id of [daily,empty,uuid()])await assert.rejects(rpc(0,'ask',{...a,id}),/Unavailable/);
await assert.rejects(rpc(2,'status',a),/Unavailable/);
const sdp="v=0\r\ns=-\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n";
const invited=await rpc(0,"ask",a);a.call=b.call=invited.call;
assert.equal(invited.state,"pending");assert.equal((await rpc(1,"status",b)).state,"invited");
await assert.rejects(rpc(0,"accept",a),/Unavailable/);
await assert.rejects(rpc(0,"offer",{...a,sdp}),/Invalid/);
await assert.rejects(rpc(1,"accept",{...b,call:uuid()}),/Expired/);
assert.equal((await rpc(1,'accept',b)).state,"ready");
assert.equal((await rpc(1,'status',{...b,tab:uuid()})).state,'elsewhere');
await assert.rejects(rpc(1,"offer",{...b,sdp}),/Invalid/);
await assert.rejects(rpc(0,"offer",{...a,sdp:sdp+"m=video 9"}),/Invalid/);
assert.equal((await rpc(0,"offer",{...a,sdp})).sdp,null);
assert.equal((await rpc(1,"status",b)).sdp,sdp);
await assert.rejects(rpc(0,"offer",{...a,sdp}),/Invalid/);
await rpc(1,"answer",{...b,sdp});
assert.equal((await rpc(0,'status',a)).sdp,sdp);
await rpc(0,'status',{...a,received:true});
assert.equal((await rpc(0,'status',a)).sdp,null);
assert.equal((await contact(0,'chat_read',{id:game})).state,'off');
await rpc(0,'leave',a);assert.equal((await rpc(1,'status',b)).state,'off');
const second=await rpc(1,"ask",b);
await assert.rejects(rpc(0,'accept',a),/Expired/);
await rpc(0,"decline",{...a,call:second.call});
assert.equal((await rpc(1,'ask',b)).state,"closed");
console.log("PASS spectator, daily, unpaired, self-consent, stale call, wrong tab, offer replay, audio only, decline, separate text");
await reset();
const other=await newGame();a.id=b.id=other;
a.call=b.call=(await rpc(0,'ask',a)).call;await rpc(1,'accept',b);await rpc(0,'offer',{...a,sdp});
await reset();await db.query("insert into academy.connections values($1,$2,true)",[black,white]);
assert.equal((await rpc(0,'status',a)).state,"closed");
await reset();assert.equal(await first("select count(*)::int from academy.voice96 where offered is not null"),0);
await db.exec("delete from academy.connections");
assert.equal((await rpc(1,'status',b)).state,"closed");
await reset();await db.query("update academy.games set result='1-0' where id=$1",[other]);
assert.equal(await first('select count(*)::int from academy.voice96 where game=$1',[other]),0);
await assert.rejects(rpc(1,'status',b),/Unavailable/);
await reset();const stale=await newGame();
await rpc(1,'ask',{...b,id:stale});
await reset();await db.exec("update academy.voice96 set caller_seen=now()-interval '2 minutes';update academy.lobby_lines96 set sent=now()-interval '25 hours';select academy.clean_rooms96()");
assert.equal(await first('select count(*)::int from academy.lobby_lines96'),0);
assert.equal((await rpc(1,'status',{...b,id:stale})).state,"off");
console.log("PASS block, hangup, match-end cleanup and expired invitations / posts");
await db.close();
