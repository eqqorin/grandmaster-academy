// Reproduce the game history and record what each completed iteration sees.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {Chess} from '../../../assets/chess.mjs';
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const reference=JSON.parse(read('defense.json'));
const [game]=read('../conversion/revised-external.pgn').trim().split(/\n\s*\n(?=\[Event )/).filter(
 g=>g.includes('[Round "191"]')&&g.includes('[Result "1/2-1/2"]'));
const main=new Chess();
main.loadPgn(game);
const past=[],b=new Chess();
for (const move of main.history({verbose:true}).slice(0,43)) {
  past.push(b.fen());b.move(move.lan);
}
assert.equal(b.fen(),reference.fen);
const dir=process.argv[2];
const engine=await import(pathToFileURL(resolve(dir,'gma_engine.js')));
engine.initSync({module:readFileSync(resolve(dir,'gma_engine_bg.wasm'))});
const search=(d,n)=>engine.search_worker(b.fen(),past,d,10000,n,0,false,'',undefined,false,0);
const trials=[];
for (const {nodes,choices} of reference.tests){
  const r=search(64,nodes);
  assert.equal(r.bestMove,choices.direct.move);
  assert.equal(r.depth,choices.direct.depth);
  assert.equal(r.nodes,nodes);
  const [head,...lines]=engine.ranked_variations(b.fen(),past,64,10000,nodes).split('\n');
  const [depth,used]=head.split(' ').map(Number);
  assert.equal(used,nodes);
  const scores=lines.map(s=>s.split(' '));
  const focus=Object.fromEntries(Object.keys(reference.forced).map(m=>{
    const rank=scores.findIndex(s=>s[2]===m);
    assert(rank>=0);
    return [m,{rank:rank+1,cp:Number(scores[rank][1])}];
  }));
  trials.push({nodes,single:{depth:r.depth,move:r.bestMove},ranked:{depth,move:scores[0][2],focus}});
}
const depths=[];
for(let d=1;d<=trials.at(-1).single.depth;d++){
  const r=search(d,trials.at(-1).nodes);
  assert.equal(r.depth,d);assert(r.nodes<=trials.at(-1).nodes);
  depths.push({depth:d,nodes:r.nodes,move:r.bestMove,cp:r.scoreCp,line:r.pv});
}
console.log(JSON.stringify({trials,depths},null,2));
