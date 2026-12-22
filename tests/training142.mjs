// Run with node --test tests/training142.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

let run=0;
async function tabs(t,initial={}){
  const profile='training142-'+(++run),key='gm-drills66:'+profile;
  const store=new Map([[key,JSON.stringify(initial)]]);
  const saved=()=>JSON.parse(store.get(key)??'{}');
  const storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
  const context={localStorage:storage,academyLocalProfile:profile,window:new EventTarget()};
  for(const [name,value] of Object.entries(context)){
    const old=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,name,old):delete globalThis[name]);
  }
  const [a,b]=await Promise.all(['a','b'].map(id=>import('../training.js?'+profile+id)));
  return {a,b,saved,storage,clear:()=>store.delete(key),restore:x=>store.set(key,JSON.stringify(x))};
}
const lesson=[20132,1,2,2,1,20132];
const week=20129,plan={week,focus:'tactics',lessons:['fork-1-a','fork-2-a'],
  tests:['fork-3-a','discoveredAttack-2-a','skewer-2-a'],before:2,beforeDetail:[1,0,1]};

test('lesson, weekly and ordinary training writes from two tabs retain each other',async t=>{
  const {a,b,saved}=await tabs(t,{cards:[{fen:'example',bestU:'e2e4',theme:'Opening'}]});
  const card=b.drills()[0];
  const history={games:[],weeks:{20129:950}};
  a.curriculumProgress142({'fork-1-a':lesson});
  b.weeklyResults142([plan]);
  a.reportHistory141(history);
  b.complete(card);
  a.record('study');
  assert.equal(card,b.drills()[0]);
  assert.equal(saved().cards[0].repetitions,1);
  assert.deepEqual(saved().history141,history);
  assert.deepEqual(a.weeklyResults142(),[plan]);
  assert.deepEqual(b.curriculumProgress142(),{'fork-1-a':lesson});
  assert.deepEqual(saved().actions,{lesson:1,weeklyCheck:1,drill:1,study:1});
});

test('disjoint lessons merge, conflicting scores cannot replace the first attempt',async t=>{
  const {a,b,saved}=await tabs(t);
  const openA=a.curriculumProgress142(),openB=b.curriculumProgress142();
  a.curriculumProgress142({...openA,'fork-1-a':lesson});
  b.curriculumProgress142({...openB,'fork-2-a':lesson});
  assert.deepEqual(saved().curriculum142,{'fork-1-a':lesson,'fork-2-a':lesson});
  const first={...plan,before:undefined,beforeDetail:[1]};
  a.weeklyResults142([first]);
  b.record('visit');
  assert.throws(()=>b.weeklyResults142([{...plan,before:3,beforeDetail:[1,1,1]}]),/changed/);
  assert.deepEqual(saved().weekly142[0].beforeDetail,[1]);
  a.weeklyResults142([plan]);
  assert.equal(b.weeklyResults142()[0].before,2);
  assert.equal(saved().actions.weeklyCheck,2);
});

test('clears and backup restores survive stale writes and open editors',async t=>{
  const old={curriculum142:{old:lesson},weekly142:[plan],cards:[{theme:'old'}]};
  const {a,b,clear,saved,restore}=await tabs(t,old);
  const open=b.curriculumProgress142();
  clear();
  a.record('visit');
  b.reportHistory141({games:[]});
  assert.equal(saved().curriculum142,undefined);
  assert.equal(saved().weekly142,undefined);
  assert.equal(saved().cards,undefined);
  assert.throws(()=>b.weeklyResults142([{...plan,after:3}]),/changed/);
  b.curriculumProgress142({...open,new:lesson});
  assert.deepEqual(saved().curriculum142,{new:lesson});
  restore({curriculum142:{restored:lesson}});
  b.record('review');
  assert.deepEqual(saved().curriculum142,{restored:lesson});
  assert.deepEqual(a.weeklyResults142(),[]);
});

test('storage failures report unsaved progress without committing stale changes later',async t=>{
  const {a,b,saved,storage}=await tabs(t);
  let syncs=0;
  window.addEventListener('save85',()=>syncs++);
  const {getItem,setItem}=storage;
  storage.setItem=()=>{throw Error('full')};
  assert.throws(()=>a.curriculumProgress142({fork:lesson}),/could not be saved/);
  assert.throws(()=>b.weeklyResults142([plan]),/could not be saved/);
  storage.setItem=setItem;
  storage.getItem=()=>{throw Error('blocked')};
  assert.throws(()=>a.weeklyResults142([plan]),/could not be saved/);
  storage.getItem=getItem;
  assert.deepEqual(a.curriculumProgress142(),{});
  assert.deepEqual(b.weeklyResults142(),[]);
  a.record('visit');
  assert.equal(saved().curriculum142,undefined);
  assert.equal(saved().weekly142,undefined);
  assert.deepEqual(saved().actions,{visit:1});
  assert.equal(syncs,0);
  b.curriculumProgress142({fork:lesson});
  a.weeklyResults142([plan]);
  assert.equal(syncs,2);
});

test('only the latest twelve weeks are retained and returned records are isolated',async t=>{
  const {a,b,saved}=await tabs(t);
  const weeks=Array.from({length:15},(_,i)=>({...plan,week:week-i*7}));
  const result=a.weeklyResults142(weeks);
  assert.deepEqual(result,weeks.slice(0,12));
  result[0].beforeDetail[0]=0;
  a.record('study');
  assert.equal(saved().weekly142[0].beforeDetail[0],1);
  assert.deepEqual(b.weeklyResults142(),weeks.slice(0,12));
});
