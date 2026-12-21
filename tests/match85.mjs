import {PGlite} from "@electric-sql/pglite";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
const db=new PGlite(),dir="supabase/migrations/";
const migration=name=>readFileSync(dir+readdirSync(dir).find(n=>n.endsWith("_"+name+".sql")),"utf8");
const fixture=readFileSync("tests/clocks.mjs","utf8").split("await db.exec(\x60")[1].split("\x60);")[0];
await db.exec(fixture);
await db.exec("alter table auth.users add column is_anonymous boolean default false;create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;create table academy.presence(device text primary key,who text,seen timestamptz,away boolean default false);create table academy.dashboard_admins(user_id uuid primary key)");
for(const m of ["guest_limits","clocks","contact","community","activity"])await db.exec(migration(m));
const membership=migration("membership_and_activity");
await db.exec(membership.split("-- Keep older")[0]+"\nCREATE OR REPLACE FUNCTION public.academy_social"+membership.split("CREATE OR REPLACE FUNCTION public.academy_social")[1].split("revoke all on function public.academy_social")[0]);
await db.exec(migration("training_and_matchmaking"));
await db.exec(migration("open_queue"));
const first=async(s,p=[])=>Object.values((await db.query(s,p)).rows[0])[0];
const a=await first("select id from academy.players limit 1");
const b=await first("with u as(insert into auth.users default values returning id) insert into academy.players select 'u:'||id,'Two',800 from u returning id");
const uid=async(id,role="authenticated")=>db.exec("reset role;select set_config('test.uid','"+id.slice(2)+"',false);set role "+role);
const rpc=(task,id=null,name=null)=>first("select public.academy_match85($1,$2,$3)",[task,id,name]);
await uid(a,"anon");await assert.rejects(rpc("desk"),/permission denied/);
await uid(a);await assert.rejects(db.query("select * from academy.wait_samples"),/permission denied/);
assert.deepEqual((await rpc("desk")).waits,[]);
await uid(b);await rpc("allow");
await uid(a);assert.equal((await rpc("challenge",null,"Two")).error,"unavailable");
await db.exec("reset role");
await first("select public.academy_social($1,'listed','{}')",[b]);
await uid(a);assert.deepEqual((await rpc("desk")).available,["Two"]);
const invitation=await rpc("challenge",null,"Two");
assert.ok(invitation.id);
await db.exec("reset role");
assert.equal(await first("select reserved from academy.games where id=$1",[invitation.id]),b);
await db.exec("update academy.games set result='cancelled';update academy.clock_ratings set rating=1100 where player='"+b+"'");
const join=id=>first("select public.academy_play($1,'queue',$2)",[id,{seconds:600,inc:0,rated:true}]);
const older=await join(a),newer=await join(b);
assert.ok(older.waiting&&newer.waiting);
await uid(b);
assert.deepEqual(await rpc("pair",newer.id),{});
await db.exec("reset role;update academy.games set stamp=stamp-interval '30 seconds' where id='"+older.id+"'");
await uid(a);assert.deepEqual(await rpc("pair",newer.id),{});
await uid(b);assert.equal((await rpc("pair",newer.id)).id,older.id);
assert.deepEqual(await rpc("pair",newer.id),{});
assert.deepEqual((await rpc("desk")).waits,[]);
await db.exec("reset role");
assert.equal(await first("select count(*)::int from academy.games where b is not null and result is null"),1);
assert.equal(await first("select count(*)::int from academy.wait_samples"),1);
await db.exec("insert into academy.wait_samples(seconds,inc,rated,elapsed) values(600,0,true,6),(600,0,true,9),(600,0,true,14),(600,0,true,20)");
await uid(a);const desk=await rpc("desk");assert.deepEqual(desk.waits,[{seconds:600,inc:0,rated:true,samples:5,median:14}]);
// Check the full queue transition and scoring routine with local accounts.
await db.exec("reset role");
const clearSeats=async (ra,rb)=>{
  await db.exec("reset role;update academy.games set result='cancelled' where result is null;");
  for(const [player,rating] of [[a,ra],[b,rb]]){
    await db.query("update academy.players set rating=$1 where id=$2",[rating,player]);
    await db.query("update academy.clock_ratings set rating=$1,played=0 where player=$2",[rating,player]);
  }
};
const play=(p,op,args)=>first("select public.academy_play($1,$2,$3)",[p,op,args]);
const queue=(p,rated,seconds=180,inc=0)=>play(p,"queue",{seconds,inc,rated});
const age=(id,s)=>db.query("update academy.games set stamp=clock_timestamp()-$1*interval '1 second' where id=$2",[s,id]);
const read=(p,id)=>play(p,"read",{id});
const realRatings=async()=>JSON.stringify((await db.query("select p.id,p.rating,c.rating as pool_rating,c.pool,c.played from academy.players p join academy.clock_ratings c on c.player=p.id order by p.id,c.pool")).rows);
await uid(a);
await assert.rejects(db.query("select academy.queue_choice94($1,180,0,true,null)",[a]),/permission denied/);
await assert.rejects(play(a,"queue",{rated:true,seconds:180,inc:0}),/permission denied/);
if(process.argv.includes('--browser')){
  const {createInterface}=await import('node:readline');
  await clearSeats(2300,400);
  console.log('ready');
  for await(const message of createInterface({input:process.stdin})){
    try{
      await db.exec("reset role");
      const {side,task,op,...rest}=JSON.parse(message),player=side===0?a:b;
      if(task){
        await uid(player);
        console.log(JSON.stringify(await rpc(task,rest.search_id)));
      }else if(op==="elapsed"){
        await age(rest.id,13);
        console.log('{}');
      }else console.log(JSON.stringify(await play(player,op,rest)));
    }catch(e){console.log(JSON.stringify({error:e.message}));}
  }
  await db.close();
  process.exit(0);
}
for (const [ra,rb,requestA,requestB,secs,delay,counts] of [
  [400,2300,true,true,180,13,false], [2300,400,true,true,180,13,false],
  [400,2300,false,false,180,0,false], [2100,2300,true,true,180,0,true],
  [1900,2300,true,true,180,13,true], [1899,2300,true,true,180,13,false],
  [2100,2100,true,false,180,13,false],[2100,2100,false,true,180,13,false],
  [2300,400,true,true,259200,0,false],[1900,2300,true,true,86400,0,true]
]){
  await clearSeats(ra,rb);
  const initial=await realRatings();
  const left=await queue(a,requestA,secs);
  assert.ok(left.waiting);
  if(delay)await age(left.id,delay);
  const right=await queue(b,requestB,secs);
  assert.equal(right.id,left.id);
  assert.equal(right.rated,counts);
  const seen=await read(a,left.id);
  assert.equal(seen.rated,counts);
  assert.equal(seen.waiting,false);
  const result=await play(b,"resign",{id:right.id,version:right.version});
  assert.ok(['1-0','0-1'].includes(result.result));
  assert.equal((await realRatings())!==initial,counts);
  if(!counts)assert.equal(result.delta,0);
}
console.log("PASS all-Elo initial matching for both colors, 200/400/401 boundaries, mixed modes, Daily and protected outcomes");
for (const [wantA,wantB] of [[true,true],[true,false],[false,true]]){
  await clearSeats(2300,400);
  const initial=await realRatings();
  const left=await queue(a,wantA),right=await queue(b,wantB);
  assert.ok(left.waiting&&right.waiting);
  await age(left.id,10);
  await uid(b);
  assert.deepEqual(await rpc("pair",right.id),{});
  await db.exec("reset role");
  await age(left.id,13);
  await uid(b);
  assert.equal((await rpc("pair",right.id)).id,left.id);
  assert.deepEqual(await rpc("pair",right.id),{});
  await db.exec("reset role");
  const r=await read(b,left.id);
  assert.equal(r.rated,false);
  assert.equal((await read(a,left.id)).rated,false);
  await play(b,"resign",{id:left.id,version:r.version});
  assert.equal(await realRatings(),initial);
}
await clearSeats(400,2300);
const keep=await queue(a,true,180,2);await age(keep.id,55);
assert.ok((await queue(b,true,180,0)).waiting);
await clearSeats(400,2300);
const oldSeat=await queue(a,true);await age(oldSeat.id,121);
assert.ok((await queue(b,true)).waiting);
await clearSeats(400,2300);
const avoid=await queue(a,true);await age(avoid.id,45);
const c=await first("with u as(insert into auth.users default values returning id) insert into academy.players select 'u:'||id,'Three',2220 from u returning id");
// Put two existing seats in the pool to test closest selection.
const close=await first("insert into academy.games(w,kind,seconds,inc,rated,white_ms,black_ms) values($1,'queue',180,0,true,180000,180000) returning id",[c]);
assert.equal((await queue(b,true)).id,close);
assert.equal((await read(a,avoid.id)).waiting,true);
await clearSeats(400,2300);
await uid(a);
console.log("PASS time gate, older seat retained, repeated pair, protected finish, differing increments, expiry and closest first");
await db.exec("reset role;update auth.users set email_confirmed_at=null where id=auth.uid();set role authenticated");
await assert.rejects(rpc("desk"),/Sign in/);
await db.close();
console.log("PASS verified identity, private invitations, visibility, anonymous denial, waiting pair expansion, one transition, minimum sample and exact median");
