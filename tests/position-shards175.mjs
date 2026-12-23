import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../assets/chess.mjs';
import {canonicalPosition,positionSearch} from '../positions143.js';
import {part,stride} from '../position-key143.js';

const entries=[];
for(const m of new Chess().moves({verbose:true})){
  const {game,fen,key}=canonicalPosition(m.after),name=part(key)+'.bin';
  if(entries.some(e=>e.name===name))continue;
  const reply=game.moves({verbose:true})[0];
  const square=s=>'abcdefgh'.indexOf(s[0])+8*(Number(s[1])-1);
  const bytes=new ArrayBuffer(stride),view=new DataView(bytes);
  view.setUint32(0,key[0],true);view.setUint32(4,key[1],true);
  view.setUint32(8,(entries.length|((square(reply.from)|(square(reply.to)<<6))<<17))>>>0,true);
  entries.push({name,bytes,fen,expected:[{id:entries.length,move:reply.lan,san:reply.san}]});
  if(entries.length===5)break;
}
assert.equal(entries.length,5);
const [a,b,c,d,e]=entries;
const manifest={version:143,games:120000,license:'CC BY-SA 4.0',sizes:Array(128).fill(stride),positions:128};
function loader(defer){
  const visits=new Map();let manifests=0;
  const search=positionSearch(async(name,kind)=>{
    if(kind==='json'){manifests++;return manifest}
    const n=(visits.get(name)||0)+1;visits.set(name,n);
    if(defer&&name===a.name&&n===1)return defer();
    return entries.find(e=>e.name===name).bytes;
  });
  return {search,visits,manifests:()=>manifests};
}
test('the four-shard cache keeps a recently used opening hot and shares simultaneous downloads',async()=>{
  const {search,visits,manifests}=loader();
  const simultaneous=await Promise.all([search(a.fen),search(a.fen)]);
  assert.deepEqual(simultaneous,[a.expected,a.expected]);
  for(const entry of [b,c,d,a,e,a,b])assert.deepEqual(await search(entry.fen),entry.expected);
  assert.equal(visits.get(a.name),1,'recently used shard must stay cached');
  assert.equal(visits.get(b.name),2,'least recent shard must be fetched again');
  assert.equal(manifests(),1);
});
test('a rejected evicted request never deletes a newer download for the same shard',async()=>{
  let start,fail;
  const started=new Promise(resolve=>start=resolve);
  const stalled=new Promise((_,reject)=>fail=reject);
  const {search,visits}=loader(()=>{start();return stalled});
  const old=search(a.fen),rejected=assert.rejects(old,/offline/);
  await started;
  for(const entry of [b,c,d,e])await search(entry.fen);
  assert.deepEqual(await search(a.fen),a.expected);
  fail(Error('offline'));await rejected;
  assert.deepEqual(await search(a.fen),a.expected);
  assert.equal(visits.get(a.name),2,'newer successful shard must survive an older failure');
});
test('an incomplete download is rejected and retried rather than retained',async()=>{
  const {search,visits}=loader(()=>new ArrayBuffer(1));
  await assert.rejects(search(a.fen),/Incomplete position data/);
  assert.deepEqual(await search(a.fen),a.expected);
  assert.deepEqual(await search(a.fen),a.expected);
  assert.equal(visits.get(a.name),2);
});
