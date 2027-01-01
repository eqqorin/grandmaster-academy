import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const clock = process.env.CPU_TIME==='1' ? () => {
  const {user,system}=process.threadCpuUsage();
  return (user+system)/1000;
} : () => performance.now();
const engines=[];
for (const dir of process.argv.slice(3)) {
  const api=await import(pathToFileURL(resolve(dir,'gma_engine.js')));
  api.initSync({module:readFileSync(resolve(dir,'gma_engine_bg.wasm'))});
  engines.push(api);
}
const positions=JSON.parse(readFileSync(new URL('../../../assets/problems.json',import.meta.url)))
  .filter(p=>p[4]!=='mateIn1' && p[1].split(' ')[0].match(/[a-z]/gi).length>=18)
  .slice(0,48).map(p=>p[1]);
assert.equal(positions.length,48);
const times=[[],[]];
for(let round=-1;round<4;round++){
  for(const [index,fen] of positions.entries()){
    const answers=[];
    for(const side of ((index+round)&1)?[0,1]:[1,0]){
      const start=clock();
      const {bestMove,depth,scoreCp,mateIn,pv,nodes}=engines[side].search_worker(
        fen,[],64,10000,Number(process.argv[2]),0,false,'',undefined,false,0);
      const ms=clock()-start;
      if(round>=0) times[side].push(ms);
      answers.push({bestMove,depth,scoreCp,mateIn,pv,nodes});
    }
    assert.deepEqual(answers[0],answers[1]);
  }
}
const results=times.map(samples=>{
  const ordered=samples.slice().sort((a,b)=>a-b);
  return {count:samples.length,medianMs:+((ordered[95]+ordered[96])/2).toFixed(3),
    totalMs:+samples.reduce((a,b)=>a+b,0).toFixed(2)};
});
console.log(JSON.stringify({budget:Number(process.argv[2]),node:process.version,previous:results[0],release:results[1]},null,2));
