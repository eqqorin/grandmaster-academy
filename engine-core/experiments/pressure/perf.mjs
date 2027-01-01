// Interleaved warm WASM runs. Compare CPU per node since the search trees differ.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {Chess} from '../../../assets/chess.mjs';
import {createHash} from 'node:crypto';
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const expected=['87a786f30eb801973828c2d4f40521a05120448731c8a9fdc0729f51d0f4d9f6','82ae6b3a487f0f3166d94453c8404b57524b99bfa17462d826e9b1743b0a7bfc','475bd275ceff0c8e4bd5493b48ae2aaf7748733ee74473050527976e739c7db9'];
const names=['control','packed','compact'];
const models=[];
for(const [idx,dir] of process.argv.slice(2).entries()){
 const api=await import(pathToFileURL(resolve(dir,'gma_engine.js')));
 const bytes=readFileSync(resolve(dir,'gma_engine_bg.wasm'));
 api.initSync({module:bytes});
 const sha=createHash('sha256').update(bytes).digest('hex');
 assert.equal(sha,expected[idx]);
 models.push({api,sha,bytes:bytes.length});
}
assert.equal(models.length,3);
const samples={
 tactics:JSON.parse(read('../../../assets/problems.json')).filter(p=>p[4]!=='mateIn1' &&
   p[1].split(' ')[0].match(/[a-z]/gi).length>=18).slice(0,48).map(p=>p[1]),
 openings:read('../rookhold/development.pgn').trim().split(/\n\s*\n(?=\[Event )/).slice(0,32).map(p=>{
    const b=new Chess();b.loadPgn(p.split(/\n\s*\n/).at(-1));assert.equal(b.history().length,16);return b.fen();
 })
};
const median=a=>{const v=[...a].sort((a,b)=>a-b);return (v[Math.floor(v.length/2)]+v[Math.floor((v.length-1)/2)])/2};
const out={node:process.version,names,hashes:models.map(m=>m.sha),bytes:models.map(m=>m.bytes)};
for(const [group,positions] of Object.entries(samples)){
 const rows=[];
 assert.equal(positions.length,group==='tactics'?48:32);
 const budget=group==='tactics'?12000:32000;
 for(let round=-1;round<3;round++){
  for(const [i,fen] of positions.entries()){
   const cpu=[],wall=[],nodes=[],depth=[],answers=[];
   for(let step=0;step<3;step++){
    const j=(i+round+step+3)%3;
    const before=process.cpuUsage(),start=performance.now();
    const r=models[j].api.search_worker(fen,[],64,10000,budget,0,false,'',undefined,false,0);
    wall[j]=Math.round(1000*(performance.now()-start));
    const elapsed=process.cpuUsage(before);
    cpu[j]=elapsed.system+elapsed.user;
    assert(r.nodes>0&&r.nodes<=budget&&r.depth>0&&r.bestMove);
    nodes[j]=r.nodes;depth[j]=r.depth;
    answers[j]=[r.bestMove,r.scoreCp,r.mateIn,r.pv,r.nodes,r.depth];
   }
   assert(answers.every(a=>a[0]));
   if(round>=0) rows.push({round,i,nodes,depth,cpu,wall});
  }
 }
 const stats=key=>{
  const total=(arr,j,field)=>arr.reduce((a,r)=>a+r[field][j],0);
  const usPerNode=(arr,j)=>total(arr,j,key)/total(arr,j,'nodes');
  const nsPerNode=names.map((_,j)=>1000*usPerNode(rows,j));
  const medianRatio=names.map((_,j)=>median(positions.map((_,i)=>{
     const runs=rows.filter(r=>r.i===i);
     return usPerNode(runs,j)/usPerNode(runs,0);
  })));
  return {nsPerNode,medianRatio};
 };
 out[group]={count:positions.length,iterations:3,budget,cpu:stats('cpu'),wall:stats('wall'),rows};
 console.error(group,JSON.stringify(out[group].cpu));
}
console.log(JSON.stringify(out));
