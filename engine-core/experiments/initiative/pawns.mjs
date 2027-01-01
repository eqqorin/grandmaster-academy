import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const [input,...dirs]=process.argv.slice(2);
const positions=JSON.parse(readFileSync(input,'utf8'));
const runs=[];
for (const dir of dirs) {
  const api=await import(pathToFileURL(resolve(dir,'gma_engine.js')));
  api.initSync({module:readFileSync(resolve(dir,'gma_engine_bg.wasm'))});
  const results=[];
  for (const [fen,[side,expected]] of Object.entries(positions)) {
    const search=api.search_worker(fen,[],1,10000,10000,0,false,'',undefined,false,0);
    assert.equal(search.depth,1);
    results.push({side,fen,expected,played:search.bestMove,correct:search.bestMove===expected});
  }
  runs.push(results);
}
const summary = [0,1].map(s=>{
  const a=runs[0].filter(x=>x.side===s), b=runs[1].filter(x=>x.side===s);
  const total=a.length, hits=x=>x.filter(r=>r.correct).length;
  return {side:s?'defense':'win',total,old:hits(a),release:hits(b),gains:b.filter((x,i)=>x.correct&&!a[i].correct).length,
    regressions:b.filter((x,i)=>!x.correct&&a[i].correct).length,
    exampleGain:b.find((x,i)=>x.correct&&!a[i].correct),exampleMiss:b.find(x=>!x.correct)};
});
console.log(JSON.stringify(summary,null,2));
