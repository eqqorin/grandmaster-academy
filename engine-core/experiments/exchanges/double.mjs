import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const cases=JSON.parse(readFileSync(new URL('double.json',import.meta.url)));
assert(cases.length>0);
assert.equal(new Set(cases.map(([f])=>f)).size,cases.length);
const engines=[];
for(const dir of process.argv.slice(2)){
  const api=await import(pathToFileURL(resolve(dir,'gma_engine.js')));
  api.initSync({module:readFileSync(resolve(dir,'gma_engine_bg.wasm'))});
  engines.push(api);
}
assert.equal(engines.length,2);
const report=[];
for (const depth of [1,4]){
  const result={depth,total:cases.length,before:0,after:0,gain:0,loss:0,groups:{},misses:[]};
  for(const [fen,piece,move] of cases){
    const pair=engines.map(api=>api.search_worker(fen,[],depth,10000,1000000,0,false,'',undefined,false,0));
    assert(pair.every(v=>v.depth===depth||v.mateIn!==null));
    const [a,b]=pair.map(v=>Number(v.bestMove===move));
    const g=result.groups[piece]??={total:0,before:0,after:0};
    g.total++; g.before+=a;g.after+=b;
    result.before+=a;result.after+=b;result.gain+=Number(b>a);result.loss+=Number(b<a);
    if(!b)result.misses.push({fen,move,played:pair[1].bestMove,previous:pair[0].bestMove});
  }
  report.push(result);console.error(JSON.stringify({...result,misses:result.misses.length}));
}
console.log(JSON.stringify(report,null,2));
