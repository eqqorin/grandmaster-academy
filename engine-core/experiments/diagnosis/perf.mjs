// Identical calls on one core. Use CPU time as well as wall time on the shared host.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {Chess} from '../../../assets/chess.mjs';
import {createHash} from 'node:crypto';
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const models=[];
for(const dir of process.argv.slice(2)){
 const api=await import(pathToFileURL(resolve(dir,'gma_engine.js')));
 const bytes=readFileSync(resolve(dir,'gma_engine_bg.wasm'));
 api.initSync({module:bytes});
 models.push({api,hash:createHash('sha256').update(bytes).digest('hex')});
}
assert.equal(models.length,2);
assert.equal(models[0].hash,JSON.parse(read('builds.json')).wasm);
const samples={
 tactics:JSON.parse(read('../../../assets/problems.json')).filter(p=>p[4]!=='mateIn1' &&
   p[1].split(' ')[0].match(/[a-z]/gi).length>=18).slice(0,48).map(p=>p[1]),
 openings:read('development.pgn').trim().split(/\n\s*\n(?=\[Event )/).slice(4,36).map(p=>{
    const b=new Chess();b.loadPgn(p.split(/\n\s*\n/).at(-1));assert.equal(b.history().length,16);return b.fen();
 })
};
const median=values=>{const v=[...values].sort((x,y)=>x-y);return (v[Math.floor(v.length/2)]+v[Math.floor((v.length-1)/2)])/2};
const sum=a=>a.reduce((s,x)=>s+x,0);
const out={node:process.version,hashes:models.map(m=>m.hash)};
for(const [group,positions] of Object.entries(samples)){
 assert.equal(positions.length,group==='tactics'?48:32);
 const rows=[];
 const budget=group==='tactics'?12000:32000;
 const answers=createHash('sha256');
 for(let round=-1;round<4;round++){
  for(const [i,fen] of positions.entries()){
   const order=(i+round)&1?[0,1]:[1,0];
   const result=[],cpu=[],wall=[];
   for(const j of order){
    const before=process.cpuUsage(),start=performance.now();
    const {bestMove,depth,scoreCp,mateIn,pv,nodes}=models[j].api.search_worker(fen,[],64,10000,budget,0,false,'',undefined,false,0);
    wall[j]=Math.round(1000*(performance.now()-start));
    const elapsed=process.cpuUsage(before);
    cpu[j]=elapsed.system+elapsed.user;
    result[j]={bestMove,depth,scoreCp,mateIn,pv,nodes};
   }
   assert.deepEqual(result[0],result[1]);assert(result[0].depth>0);
   answers.update(JSON.stringify(result[0]));
   if(round>=0)rows.push({round,i,nodes:result[0].nodes,cpu,wall});
  }
  console.error(group,round);
 }
 const stats=key=>{
  const totals=[0,1].map(j=>sum(rows.map(r=>r[key][j])));
  const ratios=positions.map((_,i)=>{
    const pairs=rows.filter(r=>r.i===i);
    return sum(pairs.map(r=>r[key][1]))/sum(pairs.map(r=>r[key][0]));
  });
  return {totalUs:totals,faster:ratios.filter(v=>v<1).length,
    medianRatio:median(ratios),aggregateRatio:totals[1]/totals[0]};
 };
 out[group]={count:positions.length,iterations:4,budget,answers:answers.digest('hex'),cpu:stats('cpu'),wall:stats('wall'),rows};
 console.error(JSON.stringify({group,cpu:out[group].cpu,wall:out[group].wall}));
}
console.log(JSON.stringify(out));
