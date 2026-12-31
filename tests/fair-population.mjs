// Offline evaluation of unlabeled public games. No identities or game links in output.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {Chess} from '../assets/chess.mjs';
const speeds=['blitz','rapid','classical'], bands=['low','middle','high'];
const keys=speeds.flatMap(x=>bands.map(y=>x+'-'+y));
if(process.argv[2]==='select'){
 const groups=Object.fromEntries(keys.map(k=>[k,new Map()]));
 const seen=new Set();
 for(const block of readFileSync(process.argv[3],'utf8').split(/(?=^\[Event )/m)){
  const tags=Object.fromEntries([...block.matchAll(/^\[(\w+) "([^"]*)"\]/gm)].map(m=>[m[1],m[2]]));
  if(!tags.Site||seen.has(tags.Site)||!['1-0','0-1','1/2-1/2'].includes(tags.Result))continue;
  seen.add(tags.Site);
  const [base,inc]=String(tags.TimeControl).split('+').map(Number);
  const seconds=base+40*inc;
  if(!(seconds>=180))continue;
  const speed=speeds[seconds<600?0:seconds<1800?1:2];
  const moves=block.slice(block.lastIndexOf(']')+1).replace(/\{[^}]*\}/g,' ').replace(/\d+\.+|\$\d+|[!?]/g,' ').trim().split(/\s+/).slice(0,-1);
  if(moves.length<48||moves.length>250)continue;
  for(const side of ['White','Black']){
   const rating=Number(tags[side+'Elo']),id=tags[side]?.toLowerCase();
   if(!id||id==='?'||!(rating>0))continue;
   const k=speed+'-'+bands[rating<1400?0:rating<1750?1:2], group=groups[k];
   if(!group.has(id))group.set(id,[]);
   const rows=group.get(id);
   if(rows.length<12)rows.push({site:tags.Site,side:side==='White'?'w':'b',moves});
  }
 }
 const used=new Set(),players=new Set(),selected=[];
 for(const key of keys.sort((a,b)=>groups[a].size-groups[b].size)){
  let count=0;
  for(const [id,rows] of groups[key]){
   if(players.has(id))continue;
   const games=rows.filter(g=>!used.has(g.site)).slice(0,6);
   if(games.length!==6)continue;
   players.add(id);
   games.forEach(g=>used.add(g.site));
   selected.push({key,games:games.map(({side,moves})=>({side,moves}))});
   if(++count===60)break;
  }
  console.log('Selected',key,count);
 }
 assert.ok(used.size>=2000,'Insufficient unique games');
 writeFileSync('sample.json',JSON.stringify(selected));
 process.exit(0);
}
const stats = () => ({checked:0,matched:0,critical:0,hits:0});
function summarize(games) {
  const t = stats();
  for (const game of games) for (const key of Object.keys(t)) t[key] += game[key];
  t.scans = games.filter(game => game.checked >= 6).length;
  t.enough = t.scans >= 3 && t.checked >= 30 && t.critical >= 8;
  // Integer arithmetic keeps the SQL 90% boundaries exact. A flag is for review only.
  t.flag = t.enough && 10*t.matched >= 9*t.checked && 10*t.hits >= 9*t.critical;
  return t;
}


const {sample,compare,initialize133}=await import('../supabase/worker129/engine.mjs');
const {makeWorker}=await import('../supabase/worker129/stockfish.mjs');
const worker=makeWorker(), results={};
try{
 await initialize133(worker);
 for(const {key,games} of JSON.parse(readFileSync('sample.json')).filter((_,i)=>i%12===Number(process.argv[2]))){
  const r=results[key]??={games:0,players:0,eligible:0,flags:0,checked:0};
  const history=[];
  for(const {side,moves} of games){
   const board=new Chess(),lan=moves.map(m=>board.move(m).lan),stat=stats();
   for(const row of sample(lan).filter(x=>x.side===side)){
    const v=await compare(worker,lan,row);
    if(!v)continue;
    stat.checked++;stat.matched+=+v.matched;stat.critical+=+v.critical;stat.hits+=+(v.critical&&v.matched);
   }
   history.push(stat);r.games++;r.checked+=stat.checked;
  }
  const summary=summarize(history);
  r.players++;r.eligible+=+summary.enough;r.flags+=+summary.flag;
 }
 console.log('RESULTS',JSON.stringify(results));
}finally{await worker.terminate()}
