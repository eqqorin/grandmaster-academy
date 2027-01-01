import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {Chess} from '../../../assets/chess.mjs';

const cases=JSON.parse(readFileSync(new URL('cases.json',import.meta.url)));
assert.equal(cases.length,1536);
const dir=process.argv[2];
const api=await import(pathToFileURL(resolve(dir,'gma_engine.js')));
api.initSync({module:readFileSync(resolve(dir,'gma_engine_bg.wasm'))});
const out=[];
for(const depth of [1,4,8]){
  const counts={}, moves=[], scores=[];
  let correct=0, nodes=0;
  for(const [fen,group,wdl,only] of cases){
    const pos=new Chess(fen);
    const result=api.search_worker(fen,[],depth,10000,1000000,0,false,'',undefined,false,0);
    const {bestMove,scoreCp,mateIn}=result;
    assert(result.depth===depth||mateIn!==null);
    assert(pos.moves({verbose:true}).some(m=>m.lan===only));
    assert.equal(pos.move(bestMove).lan,bestMove);
    moves.push(bestMove);
    scores.push(scoreCp??(Math.sign(mateIn)*30000));
    nodes+=result.nodes;
    counts[group]??=[0,0];
    counts[group][1]++;
    if(bestMove===only){counts[group][0]++;correct++;}
    else if(depth===1&&group==='np'&&counts[group][1]<15) console.error(fen,only,bestMove,scoreCp);
  }
  out.push({depth,correct,counts,nodes,moves,scores});
  console.error(JSON.stringify({depth,correct,counts,nodes}));
}
console.log(JSON.stringify(out,null,0));
