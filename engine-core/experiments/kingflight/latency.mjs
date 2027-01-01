// Paired local smoke measurements under load. No assertion on absolute wall time.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const cases=JSON.parse(readFileSync(new URL('cases.json',import.meta.url)));
const modules=[],timings=[],hashes=[],cpu=[[],[]];
for (const dir of process.argv.slice(2)) {
  const m=await import(pathToFileURL(resolve(dir,'gma_engine.js')));
  const bytes=readFileSync(resolve(dir,'gma_engine_bg.wasm'));
  m.initSync({module:bytes});
  modules.push(m);
  hashes.push(createHash('sha256').update(bytes).digest('hex'));
  timings.push([]);
}
assert.equal(modules.length,2);
for(let pass=0;pass<5;pass++){
  for(const [i,{fen}] of cases.entries()){
    for(let j=0;j<2;j++){
      const index=(i+pass+j)&1;
      const begin=process.threadCpuUsage();
      const start=performance.now();
      const r=modules[index].search_worker(fen,[],8,10000,0,0,false,'',undefined,false,0);
      const ms=performance.now()-start;
      const delta=process.threadCpuUsage(begin);
      if(pass>0) cpu[index].push((delta.system+delta.user)/1000);
      assert(r.nodes===0 && r.depth===0 && r.bestMove);
      if(pass>0) timings[index].push(ms);
    }
  }
}
const reports=timings.map((values,i)=>{
  values.sort((a,b)=>a-b);
  const value=q=>Number(values[Math.floor(q*values.length)].toFixed(4));
  const costs=cpu[i].sort((a,b)=>a-b);
  const quantile=q=>costs[Math.floor(q*costs.length)];
  return {medianCpuMs:quantile(.5),p95CpuMs:quantile(.95),p99CpuMs:quantile(.99),sha256:hashes[i],n:values.length,medianMs:value(.5),p95Ms:value(.95),p99Ms:value(.99),maxMs:values.at(-1)};
});
console.log(JSON.stringify(reports,null,2));
