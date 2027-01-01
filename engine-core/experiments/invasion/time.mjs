// Control, quiet-move trial, and separate quiescence trial, in that order.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Chess} from '../../../assets/chess.mjs';
const get=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const engines=[];
const guard=process.argv[2]==='--guard';
for (const path of process.argv.slice(guard?3:2)) {
  const api=await import(pathToFileURL(resolve(path,'gma_engine.js')));
  const bytes=readFileSync(resolve(path,'gma_engine_bg.wasm'));
  api.initSync({module:bytes});
  engines.push({api,sha:createHash('sha256').update(bytes).digest('hex')});
}
assert.equal(engines.length,3);
const hashes=engines.map(e=>e.sha);
const lock=JSON.parse(get('lock.json'));
if (guard) {
  const last=JSON.parse(get('time.json')).hashes;
  assert.deepEqual(hashes.slice(0,2),[last[0],last[2]]);
} else assert.deepEqual(hashes.slice(0,2),lock.wasm);
const cases = name => get(name).trim().split('\n').map(line=>{
  const [n,,fen]=line.split('|');
  return {n:+n,fen};
});
const first=cases('keys.txt'),second=cases('reserve.txt');
const boundary=JSON.parse(get('boundary.json'));
const solutions=JSON.parse(get('solutions.json'));
const checks=[0,0,0];
const sets=[];
if (guard) {
  const more=JSON.parse(get('searches.json'));
  sets.push([first,[null,null,more.first]],[cases('queen.txt'),more.queen]);
} else {
  sets.push([first,[...solutions,boundary.first]],[second,[boundary.second[0],null,boundary.second[1]]]);
}
for (const [positions,files] of sets) {
  for (const [j,file] of files.entries()) if (file) {
    assert.equal(positions.length,file.results.length);
    for (const [i,{fen,n}] of positions.entries()) {
      const [key,answers]=file.results[i];
      assert.equal(key,n);
      for(const [b,limit] of [256,1024,10000].entries()) {
        const r=engines[j].api.search_worker(fen,[],64,10000,limit,0,false,'',undefined,false,0);
        assert.equal(r.pv[0],r.bestMove);
        assert.deepEqual([r.nodes,r.depth,r.mateIn,r.pv.join(' ')],answers[b]);
        checks[j]++;
      }
    }
  }
}
console.error('Matched native outputs',checks);
const samples={
  sparse:first.slice(0,48).map(p=>p.fen),
  tactics:JSON.parse(get('../../../assets/problems.json')).filter(p=>p[4]!=='mateIn1'&&p[1].split(' ')[0].match(/[a-z]/gi).length>=18).slice(0,48).map(p=>p[1]),
  openings:get('../rookhold/development.pgn').trim().split(/\n\s*\n(?=\[Event )/).slice(0,32).map(g=>{
    const b=new Chess();b.loadPgn(g.split(/\n\s*\n/).at(-1));assert.equal(b.history().length,16);return b.fen();
  })
};
const data={hashes,checks};
const median=a=>{a.sort((x,y)=>x-y);return (a[(a.length/2)-1]+a[a.length/2])/2};
for (const [group,fens] of Object.entries(samples)) {
  const limit=group==='openings'?24000:10000;
  const rows=[];
  for(let round=-1;round<3;round++) for(const [i,fen] of fens.entries()) {
    const us=[],nodes=[];
    for(let k=0;k<3;k++) {
      const j=(round+i+k+3)%3;
      const start=process.cpuUsage();
      const r=engines[j].api.search_worker(fen,[],64,10000,limit,0,false,'',undefined,false,0);
      const elapsed=process.cpuUsage(start);
      us[j]=elapsed.system+elapsed.user;
      nodes[j]=r.nodes;
      assert(r.nodes>0&&r.nodes<=limit&&r.depth>0&&r.bestMove);
    }
    if(round>=0)rows.push({i,round,us,nodes});
  }
  const costs=normalise=>fens.map((_,i)=>engines.map((_,j)=>{
    const runs=rows.filter(r=>r.i===i);
    const sum=k=>runs.reduce((s,r)=>s+r[k][j],0);
    return sum('us')/(normalise?sum('nodes'):runs.length);
  }));
  const ratios=normalise=>[1,2].map(j=>median(costs(normalise).map(c=>c[j]/c[0])));
  data[group]={limit,positions:fens.length,rounds:3,perNode:ratios(true),perSearch:ratios(false),rows};
  console.error(group,data[group].perNode,data[group].perSearch);
}
console.log(JSON.stringify(data));
