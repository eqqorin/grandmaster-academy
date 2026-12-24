// node --test tests/sync98.mjs
// Exercise the production storage shim, backup codec and revision checks
// with synthetic tabs. No sign-in, real browser storage or network calls.
import test from "node:test";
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
    api:async (path,{expected,snapshot})=>{
      assert.equal(path,"/rest/v1/rpc/save_academy_v81");
      assert.equal(expected,env.remote?.revision??0);
      calls.push(plain(snapshot));
      env.remote={revision:expected+1,payload:plain(snapshot)};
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
