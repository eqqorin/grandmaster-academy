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
  const totals=[0,0,0,0], solved=[0,0,0,0], misses=[];
  let nodes=0;
  for (const [fen,[group,expected]] of positions) {
    const r=api.search_worker(fen,[],depth,10000,1000000,0,false,'',undefined,false,0);
    if (r.depth!==depth && r.mateIn===null) throw Error(JSON.stringify({fen,r,depth}));
    totals[group]++;
    nodes+=r.nodes;
    if (r.bestMove===expected) solved[group]++;
    else misses.push({fen,expected,played:r.bestMove,score:r.scoreCp,line:r.pv});
  }
  assert.deepEqual(totals,[256,256,256,256]);
  report.push({depth,totals,solved,nodes,missCount:misses.length,misses});
  console.error(depth,solved,misses.length,misses[0]);
}
console.log(JSON.stringify(report,null,2));
