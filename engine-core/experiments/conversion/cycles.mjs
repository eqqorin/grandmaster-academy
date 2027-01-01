import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {Chess} from '../../../assets/chess.mjs';

const cases=Object.entries(JSON.parse(readFileSync(new URL('cases.json',import.meta.url))));
assert.equal(cases.length,1024);
const [old,current]=process.argv.slice(2);
const engines=[];
for(const dir of [old,current]){
  const api=await import(pathToFileURL(resolve(dir,'gma_engine.js')));
  api.initSync({module:readFileSync(resolve(dir,'gma_engine_bg.wasm'))});
  engines.push(api);
}
const report=[];
for(const depth of [1,4,8]){
  const stats=engines.map(()=>({correct:[0,0,0,0],outcome:[0,0,0,0],third:0,ended:0}));
  let gained=0,lost=0;
  const samples=[];
  for(const [start,{group,moves,loop,only}] of cases){
    const game=new Chess(start),history=[];
    const play=m=>{history.push(game.fen()); assert.equal(game.move(m).lan,m)};
    const run=(e,d)=>e.search_worker(game.fen(),history,d,10000,1000000,0,false,'',undefined,false,0);
    moves.forEach(play);
    assert.equal(game.isThreefoldRepetition(),false);
    const rows=engines.map(e=>run(e,depth));
    for(const [index,r] of rows.entries()){
      assert.equal(r.depth,depth);
      if(r.bestMove===only)stats[index].correct[group]++;
      if(group%2?r.scoreCp===0:r.scoreCp>0)stats[index].outcome[group]++;
    }
    if(rows[0].bestMove!==only && rows[1].bestMove===only)gained++;
    if(rows[0].bestMove===only && rows[1].bestMove!==only)lost++;
    if(rows[1].bestMove!==only&&samples.length<4)samples.push({start,group,only,fen:game.fen(),move:rows[1].bestMove});
    play(loop);
    assert.equal(game.isThreefoldRepetition(),false);
    moves.forEach(play);
    for(const [index,e] of engines.entries()){
      const r=run(e,depth);
      if(r.scoreCp===0)stats[index].third++;
    }
    play(loop);
    assert.equal(game.isThreefoldRepetition(),true);
    for(const [index,e] of engines.entries()){
      const r=run(e,depth);
      if(r.scoreCp===0&&r.bestMove===null)stats[index].ended++;
    }
  }
  report.push({depth,stats,gained,lost,samples});
  console.error(JSON.stringify(report.at(-1)).slice(0,420));
}
console.log(JSON.stringify(report,null,2));
