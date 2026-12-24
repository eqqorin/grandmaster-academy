// node --test tests/sync98.mjs
// Exercise the production storage shim, backup codec and revision checks
// with synthetic tabs. No sign-in, real browser storage or network calls.
import test from "node:test";
import {execFileSync as check265} from "node:child_process";
for(const name of ["grades266","comparison266"])test(name+" move review",()=>{
 const env={...process.env};delete env.NODE_TEST_CONTEXT;
 check265(process.execPath,["tests/"+name+".mjs"],{stdio:"inherit",env});
});
for(const name of ["campaigns","league","retention","mailer"])test(name+" v265",()=>{
 const env={...process.env};delete env.NODE_TEST_CONTEXT;
 check265(process.execPath,["tests/"+name+"265.mjs"],{stdio:"inherit",env});
});
for(const name of ["account131","verify-adult","voice-client","contact-edge"])test(name+" match chat v265",()=>{
 const env={...process.env};delete env.NODE_TEST_CONTEXT;
 check265(process.execPath,["tests/"+name+".mjs"],{stdio:"inherit",env});
});
test("Academy practice, public study and transfer integrity",async()=>{
 await import("./decisions264.mjs");
 await import("./public263.mjs");
 await import("./skills264.mjs");
 await import("./path264.mjs");
 await import("./habits264.mjs");
});
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {PuzzleFlow} from "../puzzle-flow97.js";

const source = path => readFileSync(new URL("../"+path,import.meta.url),"utf8");
const storageSource = source("profile-storage.js");
const account = source("account.js");
// The account module also registers UI actions and connects on load. Extract
// only these functions so a regression test cannot initiate an auth request.
function part(start,end){
  const a=account.indexOf(start), b=account.indexOf(end,a+start.length);
  assert.ok(a>=0 && b>a,"Review test boundaries for "+start);
  return account.slice(a,b);
}
const codec = part("const el =","function action(");
const sync = part("const info =","// Recheck on return");
const alpha="00000000-0000-4000-8000-000000000001",beta="00000000-0000-4000-8000-000000000002";
const plain = value => JSON.parse(JSON.stringify(value));
const date="2026-12-21";
const baseStudy = () => ({wins:{},tries:{},days:{},rating:1000,bonus:0,migrated:true});
function tab(shared=new Map(),profile=null,initial=null){
  class Storage {
    constructor(data){this.data=data;}
    getItem(k){return this.data.get(String(k))??null;}
    setItem(k,v){
      if(this.failOnce===k){this.failOnce=null;throw Error("Quota exceeded");}
      this.data.set(String(k),String(v));
    }
    removeItem(k){this.data.delete(String(k));}
  }
  const localStorage=new Storage(shared), sessionStorage=new Storage(new Map());
  const session=profile?{user:{id:profile},access_token:"test-only"}:null;
  if(session)sessionStorage.setItem("gm-auth-tab-v1",JSON.stringify(session));
  const info={},calls=[];
  const env={
    Storage,sessionStorage,localStorage,window:{localStorage},session,crypto:globalThis.crypto,
    document:{getElementById:id=>info[id]??={}},navigator:{onLine:true},
    location:{reload(){env.reloads++;}},reloads:0,confirm:()=>true,
    remote:initial,refresh:async()=>{},
    api:async (path,{expected,snapshot,ticket_id,player})=>{
      assert.equal(path,"/rest/v1/rpc/academy_save246");
      assert.equal(player,profile);
      assert.match(ticket_id,/^[0-9a-f-]{36}$/);
      assert.equal(expected,env.remote?.revision??0);
      calls.push(plain(snapshot));
      env.remote={revision:expected+1,payload:plain(snapshot)};
      return expected+1;
    }
  };
  runInNewContext(storageSource,env);
  const logic=runInNewContext(codec+sync+
    "\n;({snapshot,validate,restore,pristine,comparable,enableAutoSync,autoSave,prepareProfile98})",env);
  const read=k=>JSON.parse(localStorage.getItem(k));
  const write=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
  return {logic,read,write,env,info,calls};
}

test("Tabs isolate guest and member records, including legacy starter progress",()=>{
  const shared=new Map();
  const guest=tab(shared), first=tab(shared,alpha), other=tab(shared,beta);
  guest.write("gm-study",{...baseStudy(),wins:{"basic-4":date}});
  guest.write("gm-tactics-v3",{4:{clean:true}});
  first.write("gm-study",{...baseStudy(),wins:{"double97-example":date}});
  first.write("gm84:"+alpha+":dna97",{goal:1500,passed:[1000],equipped:1000});
  first.write("gm-practice78:"+alpha,[{name:"private practice"}]);
  first.write("gm84:"+alpha+":lab97",{groups:{privateQueue:{seen:"ff"}}});
  first.write("gm97:second:"+alpha,[{privateDraft:true}]);
  assert.equal(guest.env.window.academyLocalProfile,"guest");
  assert.equal(tab(shared,"invalid").env.window.academyLocalProfile,"guest");
  assert.equal(other.read("gm-study"),null);
  assert.equal(first.read("gm-tactics-v3"),null);
  assert.equal(guest.read("gm-tactics-v3")[4].clean,true);
  const data=tab(shared,alpha).logic.snapshot();
  assert.deepEqual(plain(data["gm-study"].wins),{"double97-example":date});
  assert.equal(data.training85.dna97.equipped,1000);
  assert.equal(other.logic.snapshot().training85,undefined);
  assert.doesNotMatch(JSON.stringify(data),/access_token|test-only|private practice|privateQueue|privateDraft/);
});

test("Expansion mastery, missed puzzles, Double Take wins and Chess DNA survive a fresh-device restore",()=>{
  const tab1=tab(new Map(),alpha),tab2=tab(new Map(),alpha);
  const study=baseStudy(),index=JSON.parse(source("assets/packs97/index.json"));
  const pack=index.sets.find(s=>s.count===1000);
  const rows=JSON.parse(source("assets/packs97/"+pack.name+".json"));
  const q=new PuzzleFlow([],study);q.add(rows,pack.name);
  // Exercise both ends of the bounded mask and a pending recovery.
  for(const i of [0,999,512]){
    const [id,,,,theme]=rows[i];
    const r=study.tries[q.recordKey(id)]??={theme,total:0,errors:0,clean:0};
    if(i===512){r.errors++;q.recovery(id,true);}
    else {r.total++;r.clean++;assert.ok(q.creditExtra(id,date));}
  }
  study.wins["double97-example"]=date;
  const dna={passed:[1000,1500],goal:2000,equipped:1500,defense:[{source:"a.b",side:"b",n:4,good:3}]};
  tab1.write("gm-study",study);
  tab1.write("gm84:"+alpha+":dna97",dna);
  const data=plain(tab1.logic.validate(tab1.logic.snapshot()));
  tab2.logic.restore(data,alpha,true);
  assert.equal(tab2.env.reloads,1);
  assert.equal(tab2.env.localStorage.getItem("gm-sync-owner"),alpha);
  assert.deepEqual(tab2.read("gm84:"+alpha+":dna97"),dna);
  assert.equal(tab2.logic.comparable(tab2.logic.snapshot()),tab1.logic.comparable(data));
  const restored=tab2.read("gm-study"),again=new PuzzleFlow([],restored);
  again.catalog=index.sets;again.add(rows,pack.name);
  assert.ok(again.won(rows[0][0])&&again.won(rows[999][0]));
  assert.ok(again.missed(rows[512][0]));
  assert.equal(again.report().mastered,2);
  assert.equal(again.report().recovery,1);
  assert.equal(again.creditExtra(rows[999][0],date),false);
  assert.equal(restored.bonus,0);
  assert.equal(restored.tries[again.recordKey(rows[999][0])].mastered,2);
  assert.equal(restored.days[date],2);
  assert.equal(restored.wins["double97-example"],date);
});

test("Invalid expansion masks and impossible DNA do not replace existing records",()=>{
  const t=tab(new Map(),alpha),study={...baseStudy(),wins:{unit2:date}};
  t.write("gm-study",study);
  const before=plain(t.logic.snapshot());
  for(const patch of [
    {"gm-study":{...study,puzzle97:{"s-first":{wins:"0".repeat(251)}}}},
    {"gm-study":{...study,puzzle97:{"s-first":{misses:"xyz"}}}},
    {training85:{dna97:{passed:[1200]}}},
    {training85:{double99:{25:"clean"}}},
    {training85:{double99:{1:"win"}}},
    {training85:{follow99:{skill:"capture",sources:["review"],day:20001,n:1,missed:2}}},
    {training85:{dna97:{passed:[],defense:[{source:"a",side:"w",n:3,good:4}]}}}
  ])assert.throws(()=>t.logic.restore({...before,...patch},alpha,true),/Invalid or unsupported/);
  assert.deepEqual(plain(t.logic.snapshot()),before);
  assert.equal(t.env.reloads,0);
  const dna={goal:2000,passed:[]};
  t.env.localStorage.failOnce="gm84:"+alpha+":dna97";
  assert.throws(()=>t.logic.restore({...before,"gm-study":baseStudy(),training85:{dna97:dna}},alpha,true),/Quota/);
  assert.deepEqual(plain(t.logic.snapshot()),before);
  assert.equal(t.env.reloads,0);
});

test("A pre-expansion backup restores unchanged and the first pack solve is a durable edit",()=>{
  const old=tab(new Map(),alpha),fresh=tab(new Map(),alpha);
  const study=baseStudy();
  study.wins.unit7=date;
  study.days[date]=1;
  old.write("gm-study",study);
  old.write("gm-tactics-v3",{0:{clean:true},1:{clean:false}});
  const legacy=plain(old.logic.snapshot());
  assert.equal(legacy.training85,undefined);
  fresh.logic.restore(legacy,alpha,true);
  assert.deepEqual(plain(fresh.logic.snapshot()),legacy);
  const packOnly=baseStudy();
  const q=new PuzzleFlow([],packOnly);
  const set=JSON.parse(source("assets/packs97/index.json")).sets[0];
  const row=JSON.parse(source("assets/packs97/"+set.name+".json"))[0];
  q.add([row],set.name);
  packOnly.tries[q.recordKey(row[0])]={theme:row[4],errors:0,total:1,clean:1};
  q.creditExtra(row[0],date);
  assert.deepEqual(packOnly.wins,{});
  fresh.write("gm-study",packOnly);
  fresh.env.localStorage.removeItem("gm-tactics-v3");
  assert.equal(fresh.logic.pristine(fresh.logic.validate(fresh.logic.snapshot())),false);
});

test("A cloud restore merges new solves and misses with local skips, preserving independent replay cycles",()=>{
  const local=tab(new Map(),alpha),other=tab(new Map(),alpha);
  const rows=JSON.parse(source("assets/problems.json")).filter(r=>r[4]==="fork").slice(0,4);
  const [skip,won,miss,fresh]=rows;
  const queueKey="gm84:"+alpha+":lab97";
  const localQueue=new PuzzleFlow(rows,baseStudy());
  localQueue.mark(skip);
  local.write(queueKey,localQueue.snapshot);
  const study=baseStudy();
  study.wins[won[0]]=date;
  study.tries[miss[0]]={theme:"fork",errors:1,clean:0,total:0,review97:true};
  other.write("gm-study",study);
  local.logic.restore(plain(other.logic.snapshot()),alpha,true);
  const reload=()=>new PuzzleFlow(rows,local.read("gm-study"),local.read(queueKey));
  const mixed={target:won[3]},topic={...mixed,theme:"fork"};
  const q=reload();
  assert.equal(q.choose(mixed)[0],fresh[0]);
  assert.equal(q.choose(topic)[0],fresh[0]);
  assert.equal(q.choose({...mixed,review:true})[0],miss[0]);
  q.mark(fresh);
  q.reset(topic);
  local.write(queueKey,q.snapshot);
  const focusRound=reload();
  assert.equal(focusRound.choose(mixed),undefined);
  assert.equal(focusRound.choose(topic)[0],won[0]);
  focusRound.mark(won);
  focusRound.reset(mixed);
  local.write(queueKey,focusRound.snapshot);
  const mixedRound=reload();
  assert.equal(mixedRound.choose(mixed)[0],won[0]);
  assert.notEqual(mixedRound.choose(topic)[0],won[0]);
});

test("Previously loaded expansion packs honor synced wins without losing local skips",()=>{
  const set=JSON.parse(source("assets/packs97/index.json")).sets[0];
  const rows=JSON.parse(source("assets/packs97/"+set.name+".json")).slice(0,2);
  const old=new PuzzleFlow([],baseStudy());
  old.add(rows,set.name);old.mark(rows[0]);
  const study=baseStudy(),remote=new PuzzleFlow([],study);
  remote.add(rows,set.name);
  const [id,,,,theme]=rows[1];
  study.tries[remote.recordKey(id)]={theme,total:1,errors:0,clean:1};
  remote.creditExtra(id,date);
  const local=new PuzzleFlow([],study,plain(old.snapshot));
  local.catalog=[set];
  local.add(rows,set.name);
  assert.equal(local.choose({target:1000}),undefined);
  assert.equal(local.choose({target:1000,theme}),undefined);
  assert.equal(local.report().mastered,1);
});

test("Direct coach visits can save their first session without overwriting a conflict",async()=>{
  const shared=new Map(), t=tab(shared,alpha);
  assert.equal(t.logic.prepareProfile98(alpha),false);
  const sessionKey="gm84:"+alpha+":session";
  t.write(sessionKey,{ids:["unit1"],done:[]});
  await t.logic.enableAutoSync();await t.logic.autoSave();
  assert.equal(t.calls.length,1);
  const clean=tab(shared,alpha,plain(t.env.remote));
  assert.equal(clean.logic.prepareProfile98(alpha),false);
  clean.write(sessionKey,{ids:["unit1"],done:["unit1"]});
  await clean.logic.enableAutoSync();await clean.logic.autoSave();
  assert.equal(clean.calls.length,1);
  const existing=tab(new Map(),alpha);
  existing.write("gm-study",{...baseStudy(),wins:{unit1:date}});
  existing.logic.prepareProfile98(alpha);
  await existing.logic.enableAutoSync();await existing.logic.autoSave();
  assert.equal(existing.calls.length,0);
  assert.match(existing.info.cloudInfo.textContent,/confirmation/i);
});

test("Single training records restore on an otherwise unused returning profile exactly once",()=>{
  for(const payload of [
    {"gm-study":{...baseStudy(),puzzle97:{"s-first":{wins:"1"}}}},
    {training85:{dna97:{goal:1500,passed:[]}}},
    {training85:{double99:{1:"miss",2:"clean",24:"fixed"}}},
    {training85:{follow99:{skill:"capture",sources:["abc"],day:20001,n:4,missed:2}}}
  ]){
    const shared=new Map(), remote={revision:2,payload:{...plain(tab().logic.snapshot()),...payload}};
    const t=tab(shared,alpha,remote);
    t.env.localStorage.setItem("gm-sync-owner",alpha);
    assert.equal(t.logic.prepareProfile98(alpha),true);
    assert.equal(t.env.reloads,1);
    const fresh=tab(shared,alpha,remote);
    assert.equal(fresh.logic.prepareProfile98(alpha),false);
    assert.equal(fresh.env.reloads,0);
    assert.equal(fresh.logic.comparable(fresh.logic.snapshot()),fresh.logic.comparable(remote.payload));
  }
});

test("Studio edits survive an immediate reload and a second device update before any lessons",async()=>{
  const shared=new Map(), first=tab(shared,alpha);
  first.write("gm-study",baseStudy());
  await first.logic.enableAutoSync();await first.logic.autoSave();
  assert.equal(first.calls.length,1);
  const sound={names:["Zen Focus","Academy Hall"]};
  const edits={theme:"sage",piece:"frost",audio:{pack:"Zen Focus",fast:"Zen Focus",muted:true,volume:.3}};
  first.write("gm-appearance",edits); // Reload before the debounced upload.
  const reloaded=tab(shared,alpha,plain(first.env.remote));
  reloaded.env.window.academySound=sound;
  assert.equal(reloaded.logic.prepareProfile98(alpha),false);
  await reloaded.logic.enableAutoSync();await reloaded.logic.autoSave();
  assert.equal(reloaded.calls.length,1);
  assert.deepEqual(reloaded.calls[0]["gm-appearance"],edits);
  const remote=plain(reloaded.env.remote);
  remote.revision++;
  const updated={theme:"crimson",piece:"sovereign",audio:{...edits.audio,pack:"Academy Hall",muted:false}};
  remote.payload["gm-appearance"]=updated;
  const linked=tab(shared,alpha,remote);
  linked.env.window.academySound=sound;
  assert.equal(linked.logic.prepareProfile98(alpha),false);
  await linked.logic.enableAutoSync();await linked.logic.autoSave();
  assert.equal(linked.calls.length,0);
  assert.equal(linked.env.reloads,1);
  assert.deepEqual(linked.read("gm-appearance"),updated);
  assert.deepEqual(linked.read("gm-study"),baseStudy());
  const again=tab(shared,alpha,remote);
  again.env.window.academySound=sound;
  await again.logic.enableAutoSync();await again.logic.autoSave();
  assert.equal(again.env.reloads,0);
  assert.equal(again.calls.length,0);
  assert.match(again.info.cloudInfo.textContent,/synced/i);
});

test("Simultaneous Studio edits on two devices pause without overwriting either copy",async()=>{
  const shared=new Map(), first=tab(shared,alpha);
  await first.logic.enableAutoSync();await first.logic.autoSave();
  first.write("gm-appearance",{piece:"frost"});
  const remote=plain(first.env.remote);
  remote.revision++;
  remote.payload["gm-appearance"]={piece:"artisan"};
  const other=tab(shared,alpha,remote);
  await other.logic.enableAutoSync();await other.logic.autoSave();
  assert.equal(other.calls.length,0);
  assert.equal(other.env.reloads,0);
  assert.match(other.info.cloudInfo.textContent,/paused/i);
  assert.equal(other.read("gm-appearance").piece,"frost");
  assert.equal(remote.payload["gm-appearance"].piece,"artisan");
});

test("Revision checks preserve newer remote progress and skip autosaves in a live game",async()=>{
  const shared=new Map(),t=tab(shared,alpha);
  t.write("gm-study",baseStudy());
  assert.ok(t.logic.pristine(t.logic.snapshot()));
  await t.logic.enableAutoSync();await t.logic.autoSave();
  assert.equal(t.calls.length,1);
  t.write("gm84:"+alpha+":dna97",{goal:1500,passed:[]});
  t.env.window.inMatch=true;
  await t.logic.autoSave();
  assert.equal(t.calls.length,1);
  t.env.window.inMatch=false;
  await t.logic.autoSave();await t.logic.autoSave();
  assert.equal(t.calls.length,2);
  assert.equal(t.calls[1].training85.dna97.goal,1500);
  const remote=plain(t.env.remote);remote.revision++;
  remote.payload.training85.dna97.goal=2000;
  t.write("gm84:"+alpha+":dna97",{goal:1000,passed:[]});
  const other=tab(shared,alpha,remote);
  await other.logic.enableAutoSync();await other.logic.autoSave();
  assert.equal(other.calls.length,0);
  assert.match(other.info.cloudInfo.textContent,/paused/i);
  assert.equal(other.read("gm84:"+alpha+":dna97").goal,1000);
  assert.equal(remote.payload.training85.dna97.goal,2000);
});

test("Remembered sessions restore without profile or provider data and respect opt-out and logout",()=>{
  const shared=new Map();
  const first=tab(shared);
  const auth=first.env.window.academySession108;
  const value={user:{id:alpha,email:"private@example.invalid"},access_token:"access-only",
    refresh_token:"refresh-only",expires_at:123,provider_token:"never-persist"};
  auth.write(value,false);
  assert.equal(tab(shared).env.window.academyLocalProfile,"guest");
  auth.write(value,true);
  const returning=tab(shared);
  assert.equal(returning.env.window.academyLocalProfile,alpha);
  assert.doesNotMatch(JSON.stringify([...shared]),/private@example|never-persist/);
  assert.doesNotMatch(JSON.stringify(returning.logic.snapshot()),/access-only|refresh-only/);
  returning.env.window.academySession108.write({...value,refresh_token:"rotated"});
  assert.equal(auth.latest().refresh_token,"rotated");
  auth.write(null);
  assert.equal(tab(shared).env.window.academyLocalProfile,"guest");
  returning.env.window.academySession108.write(value);
  assert.equal(tab(shared).env.window.academyLocalProfile,"guest");
});

test('two devices merge independent lessons, masks, and verified counter deltas',async()=>{
 const shared=new Map(),first=tab(shared,alpha);
 const study={...baseStudy(),wins:{unit1:date},days:{[date]:1}};
 first.write('gm-study',study);first.env.localStorage.setItem('gm-sync-owner',alpha);
 await first.logic.enableAutoSync();await first.logic.autoSave();
 const remote=plain(first.env.remote);remote.revision++;
 remote.payload['gm-study']={...study,wins:{...study.wins,unit2:date},days:{[date]:3},puzzle97:{'s-one':{wins:'1'}}};
 first.write('gm-study',{...study,wins:{...study.wins,unit3:date},days:{[date]:2},puzzle97:{'s-one':{wins:'4'}}});
 const second=tab(shared,alpha,remote);await second.logic.enableAutoSync();
 const merged=second.read('gm-study');
 assert.equal(merged.days[date],4);
 assert.equal(merged.puzzle97['s-one'].wins,'5');
 assert.deepEqual(Object.keys(merged.wins).sort(),['unit1','unit2','unit3']);
 const third=tab(shared,alpha,remote);await third.logic.enableAutoSync();await third.logic.autoSave();
 assert.equal(third.calls.length,1);assert.equal(third.calls[0]['gm-study'].days[date],4);
});

test('outbox survives restart, offline writes, lost replies, duplicate delivery and account switches',async()=>{
 const code=source('devices246.js').replaceAll('export function ','function ');
 const env={crypto:globalThis.crypto,window:new EventTarget(),CustomEvent,document:{},navigator:{onLine:false}};
 const link=runInNewContext(code+';linkDevices',env);
 class Store extends Map{
  get length(){return this.size} key(i){return [...this.keys()][i]}
  getItem(k){return this.get(k)??null} setItem(k,v){this.set(k,v)} removeItem(k){this.delete(k)}
 }
 const phone=new Store(),pc=new Store(),events=new Map();let drop=true;
 const send=async(op,a)=>{
  if(op==='pull')return {rows:[...events.values()].filter(e=>e.owner===a.owner&&e.seq>a.after)};
  if(!events.has(a.key))events.set(a.key,{owner:a.owner,seq:events.size+1,kind:op,body:a.data});
  if(drop){drop=false;throw Error('Response lost')}
  return {ack:a.key};
 };
 const device=(id,s)=>link(id,send,()=>true,s);
 const game={stamp:42,pgn:'1. e4 *',side:'w',type:'practice'};
 const one=device(alpha,phone);
 assert.equal(await one.submit('game',game),false);
 assert.equal(events.size,0);
 env.navigator.onLine=true;
 await device(beta,phone).sync();assert.equal(events.size,0);
 await one.flush();assert.equal(events.size,1);assert.ok(one.status());
 const two=device(alpha,phone);await two.sync();assert.equal(events.size,1);
 await two.submit('puzzle',{fen:'position',moves:['a1a2'],time:50,solved:true});
 await two.submit('plan',{cards:[],history:[],progress:{castle:{due:55}}});
 const three=device(alpha,pc);await three.sync();await three.sync();
 assert.equal(JSON.parse(pc.get('gm-practice78:'+alpha)).length,1);
 assert.equal(JSON.parse(pc.get('gm84:'+alpha+':puzzles99')).entries.length,1);
 assert.equal(JSON.parse(pc.get('gm-lessons243:'+alpha)).progress.castle.due,55);
 assert.equal(events.size,3);
 await device(beta,pc).sync();assert.equal(pc.get('gm-practice78:'+beta),undefined);
 const gameFocus={id:'x.1',at:Date.now(),themes:['Knight fork','Knight fork']};
 await two.submit('plan',{coach254:{games:[gameFocus]}});
 await three.pull();await three.pull();
 const memory=JSON.parse(pc.get('gm84:'+alpha+':coach254'));
 assert.deepEqual(memory.games,[{...gameFocus,themes:['Knight fork']}]);
 await device(beta,pc).sync();
 assert.equal(pc.get('gm84:'+beta+':coach254'),undefined);
});

test('daily practice and personal rush records survive a signed-in device change',async()=>{
 const phone=tab(new Map(),alpha);
 phone.env.localStorage.setItem('gm-sync-owner',alpha);
 phone.write('gm-three-v1:'+alpha,{memory:[],history:[{day:3}],focus:'auto'});
 phone.write('gm-rush-v1',{personal:6});
 await phone.logic.enableAutoSync();await phone.logic.autoSave();
 const pc=tab(new Map(),alpha,plain(phone.env.remote));
 assert.equal(pc.logic.prepareProfile98(alpha),true);
 assert.equal(pc.read('gm-three-v1:'+alpha).history[0].day,3);
 assert.equal(pc.read('gm-rush-v1').personal,6);
});

test('coach progress compares distinct games and adapts tomorrow without changing a started set',async()=>{
 const {calendarDay,selectDaily}=await import('../daily254.mjs');
 const {mergeCoach254}=await import('../devices246.js');
 const day=calendarDay(),now=Date.now(),topic='Knight fork';
 const games=Array.from({length:6},(_,i)=>({id:i+'.ab',at:now-i,themes:i<3?[topic,topic]:[]}));
 const bank=(await import("../daily254.mjs")).dailyBank264(JSON.parse(source('assets/problems.json')));
 const history=mergeCoach254(null,{games:[...games,games[0]]});
 const context={bank,day,history,rating:1200,queue:[],primary:'pin',secondary:'mateIn1'};
 const plan=selectDaily(context);
 assert.equal(plan.share,4);
 assert.equal(plan.ranked[0].recent,3);
 assert.equal(plan.ranked[0].before,0);
 const newGames=[0,1,2].map(i=>({id:'f.'+i,at:now+1+i,themes:[]}));
 const attempt={id:plan.ids[0],at:now,ok:false,day};
 const saved=mergeCoach254(history,{games:newGames,workout:{...plan,start:now},trials:[attempt]});
 const retry=mergeCoach254(saved,{trials:[{...attempt,at:now+10,ok:true}]});
 assert.equal(retry.trials[0].ok,false);
 const locked=selectDaily({...context,history:retry});
 assert.deepEqual(locked.ids,plan.ids);
 assert.equal(locked.nextShare,2);
 assert.equal(selectDaily({...context,history:retry,day:day+1}).share,2);
});

test('weekly report compares distinct games by first review, tracks goals and handles sparse history',async()=>{
 const {weeklyReport,monday}=await import('../weekly257.mjs');
 const {mergeCoach254}=await import('../devices246.js');
 const start=Date.UTC(2026,11,21)/86400000;
 assert.equal(monday(start+6),start);
 assert.equal(monday(start+7),start+7);
 const game=(day,i,themes)=>({id:'a.'+i,at:new Date(2026,11,21+day,12).getTime(),themes});
 const mate='Prevent checkmate',fork='Knight fork';
 const games=[game(-7,1,[mate,mate]),game(-4,2,[mate]),game(-1,3,[mate]),
   game(0,4,[fork]),game(1,5,[fork]),game(2,6,[mate])];
 const trials=Array.from({length:10},(_,i)=>({id:'p'+i,day:start+(i<5?-1:i%3),ok:i>=3,at:i}));
 const report=weeklyReport({games:[...games,games[5]],trials:[...trials,trials[9]]},start+3);
 assert.equal(report.current.n,3);assert.equal(report.prior.n,3);
 assert.equal(report.current.days,3);assert.equal(report.current.clean,5);
 assert.match(report.improvements.join(' '),/Mate prevention.*100%.*33%/);
 assert.match(report.improvements.join(' '),/First-try puzzle solves rose/);
 assert.match(report.weaknesses[0],/Knight forks.*2 of 3.*More frequent/);
 assert.match(report.goals[2],/Knight forks/);
 assert(report.progress.every(g=>g.met===undefined&&g.status==='Met'));
 assert.equal(weeklyReport({games},start+3,1).current.n,3);
 assert.equal(weeklyReport({games},start+7).current.n,0);
 assert.equal(weeklyReport({games},start+1).current.n,2);
 assert.match(weeklyReport({games},start+1).improvements[0],/three different games/);
 assert.equal(weeklyReport({},start).goals.length,3);
 const now=new Date(2026,11,25,18).getTime();
 const batch=Array.from({length:20},(_,i)=>game(3,i+7,[mate]));
 const merged=mergeCoach254(mergeCoach254(null,{games},now),{games:batch},now);
 assert.equal(merged.games.length,20);
 assert.equal(weeklyReport(merged,start+4).current.n,23);
 const revised=mergeCoach254(merged,{games:[game(4,1,[fork])]},now);
 assert.equal(weeklyReport(revised,start+4).prior.n,3);
 assert.equal(weeklyReport(revised,start+4).current.n,23);
});

test("Weekly targets become daily actions and survive duplicate deliveries",async()=>{
 const {dailyGoals259,weeklyReport,monday}=await import("../weekly257.mjs");
 const start=monday(20810),day=i=>start+i;
 const game=(i,d,topic)=>({id:"r."+i,at:day(d)*86400000,themes:topic?[topic]:[]});
 const plan=(h,i=0)=>dailyGoals259(h,day(i));
 const fresh=plan({});
 assert(fresh.starter&&fresh.practiceToday);
 assert.equal(fresh.cleanToday,1);assert.equal(fresh.reviewsToday,1);
 const trial={day:start,id:"a",ok:true,at:1};
 const h={games:[game(1,0),game(1,0)],trials:[trial,trial,{...trial,id:"b",ok:false},{...trial,id:"b",at:2}]};
 const after=plan(h);
 assert.deepEqual(after.rows.map(r=>r.value),[1,1,1]);
 assert(!after.practiceToday&&!after.cleanToday&&!after.reviewsToday);
 assert(!plan(h,1).practiceToday);
 assert(plan(h,3).practiceToday);
 assert.equal(plan(h,6).cleanToday,2);
 assert.equal(plan(h,6).reviewsToday,2);
 assert.match(plan({},6).rows[1].action,/Too few days/);
 const exhausted=plan({trials:Array.from({length:5},(_,id)=>({...trial,id,ok:false}))});
 assert.equal(exhausted.cleanToday,0);
 assert.match(exhausted.rows[2].action,/tomorrow/);
 const fork="Knight fork";
 const games=[game(1,0,fork),game(2,2,fork),game(3,4)];
 const next=plan({games},7);
 assert.deepEqual(next.rows.map(r=>r.goal),weeklyReport({games},day(6)).goals);
 assert.equal(next.weeklyTopic,fork);
 assert(!next.rows[2].met);assert.equal(next.rows[0].value,0);
 games.push(game(4,7,fork),game(5,7,fork),game(6,7));
 const high=plan({games},7);
 assert(high.rows[0].met&&!high.rows[2].met&&high.reviewsToday===0);
 assert.equal(plan({games},8).reviewsToday,1);
 games.push(game(7,7));
 const low=plan({games},7);
 assert(low.rows[2].met&&!low.weeklyTopic&&!low.reviewsToday);
 assert.equal(plan({}).rows[0].value,0);
});
test("A weekly weakness guides fresh sets without replacing started puzzles",async()=>{
 const {selectDaily}=await import("../daily254.mjs");
 const bank=["pin","fork","mateIn1","preventMate","knightFork"].flatMap(m=>Array.from({length:8},(_,i)=>[m+i,null,null,800,m]));
 const input={bank,history:{games:[],trials:[]},rating:800,day:20000,primary:"pin",secondary:"fork",queue:[],weeklyTopic:"Knight fork"};
 const first=selectDaily(input);
 assert.equal(first.first,"knightFork");assert.equal(first.focus,input.weeklyTopic);
 const resumed=selectDaily({...input,saved:{...first,started:true},weeklyTopic:"Prevent checkmate"});
 assert.deepEqual(resumed.ids,first.ids);assert.equal(resumed.upcoming,"Prevent checkmate");
});

test("Weekly goals retain unfinished work, progress independently and cap difficulty",async()=>{
 const {dailyGoals259,weeklyReport,monday}=await import("../weekly257.mjs");
 const start=monday(20810);
 const h={games:[],trials:[]};
 const week=i=>start+7*i;
 const plan=i=>dailyGoals259(h,week(i));
 function record(i,n,days,clean,flags=0,theme="Knight fork"){
  for(let j=0;j<n;j++)h.games.push({id:i+"."+j,at:week(i)*86400000,themes:j<flags?[theme]:[]});
  for(let j=0;j<days*5;j++)h.trials.push({id:"p"+j,at:j,day:week(i)+Math.floor(j/5),ok:j<clean});
 }
 record(0,4,2,8);
 assert.deepEqual(plan(1).rows.map(r=>r.target),[4,3,4]);
 record(1,2,1,1);
 const carry=plan(2);
 assert(carry.rows.every(r=>r.note==="Carried over"&&r.value===0));
 assert.deepEqual(carry.rows.map(r=>r.target),[4,3,4]);
 assert.deepEqual(plan(3).rows.map(r=>r.target),[4,3,4]);
 record(2,4,3,12);
 assert.deepEqual(plan(3).rows.map(r=>r.target),[5,4,5]);
 assert.deepEqual(plan(3).rows.map(r=>r.goal),weeklyReport(h,week(3)-1).goals);
 record(3,7,7,35);
 assert.deepEqual(plan(4).rows.map(r=>r.target),[7,7,5]);
 record(4,7,7,35);
 assert.deepEqual(plan(5).rows.map(r=>r.target),[7,7,5]);
 h.games=[];h.trials=[];
 record(0,4,1,2,3);
 assert.equal(plan(1).rows.length,4);
 assert.equal(plan(1).rows[3].note,"Carried over");
 assert.equal(plan(1).cleanToday,1);
 record(1,2,1,4,2,"Promotion");
 assert.equal(plan(2).weeklyTopic,"Knight fork");
 assert.equal(plan(2).rows[2].note,"Carried over");
 assert.match(plan(2).rows[2].label,/65%/);
 record(2,4,1,3,2);
 assert.match(plan(3).rows[2].label,/40%/);
 assert.equal(plan(3).rows[2].note,"Tighter than 65%");
 assert.deepEqual(plan(3).rows.map(r=>r.goal),weeklyReport(h,week(3),1).goals);
 assert(dailyGoals259({},week(3)).starter);
});

test("Monthly coaching uses calendar boundaries, distinct mistakes and Sunday goal ownership",async()=>{
 const {monthlyReport}=await import("../weekly257.mjs");
 const jan=Date.UTC(2027,0,1)/86400000;
 const g=(id,d)=>({id,at:(jan+d)*86400000,themes:["Knight fork","Knight fork"]});
 const h={games:[g("a",-1),g("b",0),g("c",1),g("c",1),g("d",31)]};
 const r=monthlyReport(h,jan+2),prev=monthlyReport(h,jan+2,1);
 assert.equal(r.n,2);assert.equal(prev.n,1);
 assert.equal(prev.next,r.month);assert.equal(r.month,"January 2027");
 assert.equal(prev.mistakes.length,0);assert.match(r.mistakes[0],/Knight forks.*2\/2/);
 assert.equal(r.met,1);assert.equal(r.total,3);assert.equal(prev.total,0);
 assert.equal(r.weeks.length,1);assert.match(r.weeks[0].completed[0],/Review 3/);
 assert.equal(r.plan.length,4);assert.match(r.plan[1],/knight forks/);
 assert.equal(monthlyReport(h,jan+1).met,0);
 assert.equal(monthlyReport({},Date.UTC(2024,2,1)/86400000,1).end,Date.UTC(2024,1,29)/86400000);
});
test("Monthly ratings isolate pools, reverse later changes and reject incomplete pages",async()=>{
 const {ratingGrowth262}=await import("../weekly257.mjs");
 const day=Date.UTC(2026,11,1)/86400000,report={start:day,end:day+30};
 const game=(id,pool,change,d)=>({id,pool,change,rated:true,stamp:new Date(2026,11,1+d,12).toISOString()});
 const last=game("b","Rapid",8,10);
 const pages=[{trends:{Rapid:{rating:1230},Blitz:{rating:895}},games:[game("a","Rapid",20,31),last],more:true},
 {games:[last,game("c","Rapid",2,0),game("d","Blitz",-5,3),game("e","Rapid",50,-1)]}];
 const lines=await ratingGrowth262(report,async(name,args)=>{
  assert.equal(name,"academy_game_log");assert.equal(args.mode,"rated");
  if(pages.length===1)assert.equal(args.before_id,"b");
  return pages.shift();
 },()=>true);
 assert.deepEqual(lines,["Blitz · 900 → 895 · -5 Elo · 1 rated game","Rapid · 1200 → 1210 · +10 Elo · 2 rated games"]);
 await assert.rejects(ratingGrowth262(report,async()=>({games:[],more:true}),()=>true),/Partial/);
 assert.deepEqual(await ratingGrowth262(report,()=>assert.fail(),()=>false),[]);
});

test("Monthly stages drive weekly goals, daily pacing and the puzzle mix",async()=>{
 const {dailyGoals259,weeklyReport,monthlyReport}=await import("../weekly257.mjs");
 const {selectDaily}=await import("../daily254.mjs");
 const start=Date.UTC(2027,0,4)/86400000;
 const h={games:[],trials:[]};
 function add(day,topic){
  h.games.push({id:"a."+h.games.length,at:(start+day)*86400000,themes:topic?[topic]:[]});
 }
 const fork="Knight fork",mate="Prevent checkmate";
 for(let i=0;i<6;i++)add(-15,i<4?fork:mate);
 const daily=d=>dailyGoals259(h,start+d);
 const preview=monthlyReport(h,start-4);
 assert.match(preview.plan[0],/Review 6 different games/);
 assert.equal(daily(-1).monthly.month,"December 2026");
 const first=daily(0);
 assert.equal(first.monthly.month,preview.next);
 assert.equal(first.monthly.week,1);
 assert.equal(first.rows[0].target,6);
 assert.equal(first.weeklyTopic,fork);
 assert(first.reviewsToday>0);
 assert.deepEqual(first.rows.map(r=>r.goal),weeklyReport(h,start-1).goals);
 add(0,mate);add(1,mate);add(2,null);
 assert.equal(daily(2).weeklyTopic,fork);
 const second=daily(7);
 assert.equal(second.monthly.metric,"practice");
 assert.equal(second.monthly.target,second.rows[1].target);
 assert.equal(second.weeklyTopic,mate);
 assert.equal(second.supportTopic,fork);
 assert.match(second.monthly.reason,/Fewer/);
 const bank=["pin","fork","mateIn1","preventMate","knightFork"].flatMap(m=>Array.from({length:8},(_,i)=>[m+i,null,null,800,m]));
 const input={bank,history:h,rating:800,day:start+7,primary:"pin",secondary:"fork",queue:[],weeklyTopic:second.weeklyTopic,supportTopic:second.supportTopic};
 const set=selectDaily(input);
 assert.equal(set.first,"preventMate");assert.equal(set.secondary,"knightFork");
 h.trials.push({id:set.ids[0],at:1,day:start+7,ok:false});
 assert.match(daily(7).monthly.status,/^1 /);
 assert(!daily(7).practiceToday);
 assert.equal(daily(14).monthly.week,3);
 for(let i=0;i<8;i++)add(15,fork);
 assert.equal(daily(21).weeklyTopic,fork);
 assert.equal(daily(21).monthly.benchmark,"67%");
 const fifth=Date.UTC(2027,2,29)/86400000;
 assert.equal(monthlyReport({},fifth-30).plan.length,5);
 assert.equal(dailyGoals259({},fifth+6).monthly.week,5);
 assert.equal(dailyGoals259({},fifth+7).monthly.week,1);
});
