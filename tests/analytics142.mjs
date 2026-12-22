// node --test tests/analytics142.mjs
// Local review fixtures and an isolated mock peer service. No network calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Chess} from '../assets/chess.mjs';
import {books} from '../books.js?v=65';
import {openingLabel,reviewRows,summarizeRows,windows,peerRows} from '../analytics142.js';

const today=Math.floor(Date.now()/86400000),start=new Chess().fen();
const sample=(source,detail={})=>({
  source,moves:'e2e4 c7c5 g1f3 d7d6',start,side:'w',result:'1-0',day:today,
  all:{n:2,score:60},blunders:1,opening:{n:2,score:60},endgame:{n:0,score:0},
  coach99:{check:[2,1],capture:[0,0],mate:[0,0]},...detail
});
const rapid={pool:'Rapid',rating:943,low:800,high:1199,
  me:{games:10,score:65,draws:10,mated:20,turns:34},
  peers:{players:6,score:51,draws:12,mated:34,turns:39}};
const blitz={pool:'Blitz',rating:400,low:400,high:799,me:{games:0},peers:null};

test('opening labels respect complete matching lines, entered moves and custom starts',()=>{
  const catalog=[{name:'Line A',line:['e2e4','c7c5','g1f3']},{name:'Line B',line:['e2e4','c7c5','g1f3','d7d6']}];
  assert.equal(openingLabel(sample('1'),catalog),'Line B');
  assert.equal(openingLabel(sample('2',{moves:'e2e4 c7c5'}),catalog),'Sicilian Defense');
  assert.equal(openingLabel(sample('3',{moves:'f2f3 e7e5'}),catalog),'1. f3 e5');
  assert.equal(openingLabel(sample('4',{start:'8/1k6/8/8/8/2K5/2P5/8 w - - 0 1'}),catalog),'Custom position');
  assert.equal(openingLabel(sample('5',{moves:'Zz4'}),catalog),'Other opening');
});

test('source and demo deduplication, date bounds and invalid data rejection',()=>{
  const g=new Chess();
  const opera=books[0].line.split(' ').map(m=>g.move(m).lan).join(' ');
  const raw=[sample('1',{side:'b'}),sample('1'),sample('2',{moves:opera}),sample('3',{day:today+1}),
    sample('4',{all:{score:101,n:1}}),sample('5',{blunders:3}),null,{},sample('6',{side:'none'})];
  const clean=reviewRows(raw,today);
  assert.equal(clean.length,1);assert.equal(clean[0].r.side,'b');assert.equal(clean[0].result,'L');
  assert.equal(reviewRows(Array.from({length:90},(_,i)=>sample(String(i))),today).length,80);
  assert.deepEqual(reviewRows(null,today),[]);
});

test('move-weighted accuracy, normalized blunders, WDL and unknown results',()=>{
  const games=[sample('1'),sample('2',{side:'b',result:'0-1',all:{n:8,score:90},blunders:0,
    opening:{n:4,score:75},endgame:{n:2,score:44},coach99:{check:[1,0],capture:[4,2],mate:[1,0]}})];
  const stats=summarizeRows(reviewRows(games,today));
  assert.equal(stats.accuracy,84);assert.equal(stats.opening,70);assert.equal(stats.endgame,44);
  assert.equal(stats.score,100);assert.equal(stats.per100,10);
  assert.deepEqual(stats.tactics.check,{available:3,missed:1});
  assert.deepEqual(stats.tactics.capture,{available:4,missed:2});
  const other=summarizeRows(reviewRows([...games,sample('3',{result:'1/2-1/2'}),sample('4',{result:'*',coach99:{capture:[1,2]}})],today));
  assert.deepEqual(other.results,{W:2,D:1,L:0,'?':1});assert.equal(other.score,83.3);
  assert.equal(other.tactics.capture.missed,2);
  assert.equal(summarizeRows([]).per100,null);
  assert.equal(summarizeRows(reviewRows([sample('5',{result:'*'})],today)).score,null);
});

test('periods do not overlap, and color and opening apply to both',()=>{
  const rows=reviewRows([sample('1'),sample('2',{day:today-6}),sample('3',{day:today-7}),
    sample('4',{day:today-13}),sample('5',{day:today-14}),sample('6',{side:'b'}),
    sample('7',{moves:'e2e4 e7e5'}),sample('8',{moves:'d2d4 d7d5',day:today-7})],today);
  const selected=windows(rows,today,{side:'w',days:7,opening:'Sicilian Defense'});
  assert.equal(selected.now.games,2);assert.equal(selected.prior.games,2);
  assert.deepEqual(selected.current.map(x=>x.r.source),['1','2']);
  assert.equal(windows(rows,today,{days:7}).now.games,4);
  assert.equal(windows(rows,today,{days:7}).prior.games,3);
});

test('partial and undersized comparisons never produce peer figures',()=>{
  assert.deepEqual(peerRows({clocks:[rapid,blitz]}),[blitz,rapid]);
  for(const replacement of [{players:4},{score:120},{players:5.5},{mated:null}]){
    const [v]=peerRows({clocks:[{...rapid,peers:{...rapid.peers,...replacement}}]});
    assert.equal(v.peers,null);
  }
  assert.deepEqual(peerRows({clocks:[null,{}, {...rapid,rating:1200},{...rapid,pool:'Casual'}]}),[]);
  assert.deepEqual(peerRows({error:'auth'}),[]);
});

class Node {
  attrs={};children=[];isConnected=true;
  constructor(tag){this.tag=tag}
  setAttribute(name,value){this.attrs[name]=value}
  append(node){this.children.push(node)}
  replaceChildren(){this.children=[]}
  list(){return [this,...this.children.flatMap(n=>n.list())]}
  find(label){return this.list().find(n=>n.textContent===label||n.attrs['aria-label']===label)}
  texts(){return this.list().map(n=>n.textContent).join(' ')}
}
test('UI toggles filters, replays the selected side, keeps peers private and handles retries',async t=>{
  const state=new Map(),root=new Node('div');
  const put=(key,v)=>{
    const before=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value:v,configurable:true});
    t.after(()=>{if(before)Object.defineProperty(globalThis,key,before);else delete globalThis[key]});
  };
  const seen=[];
  put('window',{academyLocalProfile:'player',academyReview:(pgn,side)=>seen.push({pgn,side})});
  put('document',{createElement:tag=>new Node(tag)});
  put('localStorage',{getItem:key=>state.get(key)});
  let data,requests=0;
  put('compare142',async(name,args)=>{
    requests++;
    assert.equal(name,'academy_peers142');assert.deepEqual(args,{});
    if(!data)throw Error('offline');
    return data;
  });
  const url=new URL('../analytics142.js',import.meta.url);
  const js=(await readFile(url,'utf8')).replaceAll("from './","from '"+new URL('./',url).href)
    .replace("import('./gallery.js?v=123')","Promise.resolve({rpc:globalThis.compare142})");
  const {mountAnalytics}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
  state.set('gm84:player:memory85',JSON.stringify([sample('a'),sample('b',{side:'b',moves:'d2d4 d7d5'})]));
  mountAnalytics(root);
  const header=root.children[0];
  if(header.ontoggle){header.open=true;header.ontoggle()}
  assert.match(root.texts(),/2 reviews/);assert.equal(requests,0);
  const field=root.find('Review color');field.value='b';field.onchange();
  assert.match(root.texts(),/1 review/);root.find('Review game').onclick();
  assert.equal(seen[0].side,'b');assert.match(seen[0].pgn,/d4 d5/);
  await root.find('Peer comparison').onclick();
  assert.match(root.texts(),/unavailable/);
  data={clocks:[rapid,blitz]};
  await root.find('Retry comparison').onclick();
  assert.match(root.texts(),/6 peers/);assert.match(root.texts(),/14 percentage points above/);
  const selector=root.find('Peer time control');selector.value='Blitz';selector.onchange();
  assert.match(root.texts(),/at least five/);assert.doesNotMatch(root.texts(),/percentage points above/);
  await root.find('Review patterns').onclick();assert.match(root.texts(),/2 reviews/);
  await root.find('Peer comparison').onclick();assert.equal(requests,2);
  window.academyLocalProfile='guest';mountAnalytics(root);await root.find('Peer comparison').onclick();
  assert.match(root.texts(),/Sign in/);assert.equal(requests,2);
});
