// Compare both actual engines in alternating order. Read no new opening.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Chess} from '../../../assets/chess.mjs';
const get=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const engines=[];
for (const path of process.argv.slice(2)) {
  const api=await import(pathToFileURL(resolve(path,'gma_engine.js')));
  const bytes=readFileSync(resolve(path,'gma_engine_bg.wasm'));
  api.initSync({module:bytes});
  engines.push({api,sha:createHash('sha256').update(bytes).digest('hex')});
}
assert.equal(engines.length,3);
const hashes=engines.map(e=>e.sha);
assert.deepEqual(hashes.slice(0,2),[JSON.parse(get('perf.json')).hashes[0],JSON.parse(get('lock.json')).wasm]);
const samples={
  tactics:JSON.parse(get('../../../assets/problems.json')).filter(p=>p[4]!=='mateIn1'&&p[1].split(' ')[0].match(/[a-z]/gi).length>=18).slice(0,48).map(p=>p[1]),
  openings:get('../rookhold/development.pgn').trim().split(/\n\s*\n(?=\[Event )/).slice(0,32).map(g=>{
    const b=new Chess();b.loadPgn(g.split(/\n\s*\n/).at(-1));assert.equal(b.history().length,16);return b.fen();
  })
};
const data={hashes};
const median=a=>{a.sort((x,y)=>x-y);return (a[(a.length/2)-1]+a[a.length/2])/2};
for (const [group,fens] of Object.entries(samples)) {
  const limit=group==='tactics'?12000:32000;
  const rows=[];
  for(let round=-1;round<6;round++) for(const [i,fen] of fens.entries()) {
    const us=[],nodes=[],responses=[];
    for(let k=0;k<3;k++) {
      const j=(round+i+k+3)%3;
      const start=process.cpuUsage();
      const r=engines[j].api.search_worker(fen,[],64,10000,limit,0,false,'',undefined,false,0);
      const elapsed=process.cpuUsage(start);
      us[j]=elapsed.system+elapsed.user;
      nodes[j]=r.nodes;
      assert(r.nodes>0&&r.nodes<=limit&&r.depth>0&&r.bestMove);
      responses[j]=[r.bestMove,r.scoreCp,r.mateIn,r.depth,r.nodes,r.pv];
    }
    assert.deepEqual(responses[1],responses[2]);
    if(round>=0)rows.push({i,round,us,nodes});
  }
  const costs=fens.map((_,i)=>engines.map((_,j)=>{
    const runs=rows.filter(r=>r.i===i);
    const sum=k=>runs.reduce((s,r)=>s+r[k][j],0);
    return sum('us')/sum('nodes');
  }));
  const ratio=(a,b)=>median(costs.map(c=>c[a]/c[b]));
  data[group]={limit,positions:fens.length,rounds:6,ratios:[ratio(1,0),ratio(2,0),ratio(2,1)],rows};
  console.error(group,data[group].ratios);
}
console.log(JSON.stringify(data));
