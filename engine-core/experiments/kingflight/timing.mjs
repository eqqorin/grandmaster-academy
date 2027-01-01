// Measure long batches to avoid rounding each sub-millisecond call to zero.
// Alternate module order within pairs and discard the warm-up pair.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {Chess} from '../../../assets/chess.mjs';
const ordinary=process.argv[4]==='openings';
const cases=ordinary ? readFileSync(new URL('king-parent.jsonl',import.meta.url),'utf8').trim()
  .split('\n').slice(1,-1).map(line=>{
    const b=new Chess();
    for(const m of JSON.parse(line).opening.split(' ')) b.move(m);
    return {fen:b.fen()};
  }) : JSON.parse(readFileSync(new URL('cases.json',import.meta.url)));
const modules=[],hashes=[];
for (const dir of process.argv.slice(2,4)) {
  const m=await import(pathToFileURL(resolve(dir,'gma_engine.js')));
  const bytes=readFileSync(resolve(dir,'gma_engine_bg.wasm'));
  m.initSync({module:bytes});
  modules.push(m);
  hashes.push(createHash('sha256').update(bytes).digest('hex'));
}
assert.equal(modules.length,2);
const out=[];
for(const limit of ordinary?[16000]:[0,1024]){
  for(let pass=ordinary?-2:-1;pass<4;pass++){
    const runs=[];
    for(let j=0;j<2;j++){
      const index=(pass+j)&1;
      const m=modules[index];
      let nodes=0,fallback=0;
      const answers=[],completed=[];
      const begin=process.threadCpuUsage();
      const start=performance.now();
      for(const {fen} of cases){
        const r=m.search_worker(fen,[],8,30000,limit,0,false,'',undefined,false,0);
        assert(r.bestMove && r.nodes<=limit);
        nodes+=r.nodes;
        if(!r.depth) fallback++;
        answers.push([r.bestMove,r.depth,r.scoreCp,r.mateIn,r.nodes]);
        if(r.depth)completed.push([fen,answers.at(-1)]);
      }
      const elapsed=performance.now()-start;
      const cpu=process.threadCpuUsage(begin);
      const digest=createHash('sha256').update(JSON.stringify(answers)).digest('hex');
      const completedHash=createHash('sha256').update(JSON.stringify(completed)).digest('hex');
      runs[index]={completedHash,module:hashes[index],n:cases.length,cpuMs:(cpu.system+cpu.user)/1000,
        elapsedMs:Math.round(elapsed*1000)/1000,nodes,fallback,digest};
    }
    assert.equal(runs[0].completedHash,runs[1].completedHash);
    if(ordinary)assert(runs.every(r=>r.fallback===0));
    if(!limit)assert(runs.every(r=>r.fallback===cases.length));
    if(limit && runs.every(r=>!r.fallback)) assert.equal(runs[0].digest,runs[1].digest);
    if(pass>=0)out.push({limit,pass,runs});
  }
}
console.log(JSON.stringify(out,null,2));
