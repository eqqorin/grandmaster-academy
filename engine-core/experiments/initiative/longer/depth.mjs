import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const [input,dir]=process.argv.slice(2);
const positions=Object.entries(JSON.parse(readFileSync(input,'utf8')));
assert.equal(positions.length,1024);
const api=await import(pathToFileURL(resolve(dir,'gma_engine.js')));
api.initSync({module:readFileSync(resolve(dir,'gma_engine_bg.wasm'))});
const report=[];
for (const depth of [1,4,8]) {
  const totals=[0,0], solved=[0,0], misses=[];
  for (const [fen,[side,expected]] of positions) {
    const search=api.search_worker(fen,[],depth,10000,500000,0,false,'',undefined,false,0);
    assert.equal(search.depth,depth);
    totals[side]++;
    if (search.bestMove===expected) solved[side]++;
    else misses.push({fen,expected,played:search.bestMove});
  }
  report.push({depth,totals,solved,missCount:misses.length,firstMiss:misses[0]});
}
console.log(JSON.stringify(report,null,2));
