// node --test tests/archive142.mjs, from a checkout with assets/masters142.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {prepareIndex,searchGames,playerCandidates,openingProfile,describeGame,replay,toPgn,modernCount} from '../archive142.js';
import {Chess} from '../assets/chess.mjs';
const read=file=>JSON.parse(readFileSync(new URL('../assets/masters142/'+file+'.json',import.meta.url)));
const d=read('index'),index=prepareIndex(d),sources=read('sources'),seen=new Set();
assert.equal(sources.license,d.license);
assert.equal(sources.months.reduce((s,m)=>s+m.count,0),modernCount);
assert(index.years.includes(2026));
assert(d.top>50000);
assert(searchGames(index,{q:'Carlsen'}).length>10);
const player=searchGames(index,{q:'Carlsen',field:'player'});
assert(player.length>10&&player.every(i=>d.rows[i].slice(0,2).some(p=>/carlsen/i.test(d.players[p]))));
const white=searchGames(index,{q:'Carlsen',field:'player',color:'white'});
assert(white.length&&white.length<player.length&&white.every(i=>/carlsen/i.test(d.players[d.rows[i][0]])));
assert(searchGames(index,{q:'B90',color:'black'}).length>0);
assert.equal(searchGames(index,{q:'ZZZZZ-absent'}).length,0);
const exact=playerCandidates(index,'Magnus Carlsen').find(p=>/magnus/i.test(p.name)&&/carlsen/i.test(p.name));
assert(exact);
for(const color of ['white','black']){
  const prep=openingProfile(index,exact.id,color);
  const games=searchGames(index,{playerId:exact.id,color});
  assert.equal(prep.total,games.length);assert(prep.total>0);
  assert.equal(prep.openings.reduce((n,o)=>n+o.games,0),prep.total);
  const top=prep.openings[0],selected=searchGames(index,{playerId:exact.id,openingId:top.id,color});
  assert.equal(selected.length,top.games);
  for(const o of prep.openings)assert.equal(o.wins+o.draws+o.losses,o.games);
  const newest=openingProfile(index,exact.id,color,String(index.years[0]));
  assert.equal(newest.total,searchGames(index,{playerId:exact.id,color,year:String(index.years[0])}).length);
}
const tiny={d:{players:['Alice','Bob'],openings:['Open game'],rows:[[0,1,20260101,2500,2500,1,0,'C20',0,20]]},players:['alice','bob'],events:['event'],openings:['open game']};
assert.equal(searchGames(tiny,{field:'player',q:'Alice Bob'}).length,0);
assert.deepEqual(searchGames(tiny,{playerId:0,openingId:0,color:'white'}),[0]);
assert.equal(openingProfile(tiny,0,'white').openings[0].wins,1);
assert.equal(openingProfile(tiny,1,'black').openings[0].losses,1);
assert.equal(openingProfile(tiny,1,'white').total,0);

const test=searchGames(index,{result:'-1',year:'2026',min:2500,order:'strength'});
assert(test.length>0);assert(test.every(i=>d.rows[i][5]===-1&&Math.min(d.rows[i][3],d.rows[i][4])>=2500));
let plies=0,replays=0;
for(let page=0;page<d.rows.length/d.per;page++){
  const batch=read('games-'+page);
  assert.equal(batch.length,d.per);
  for(const [j,record] of batch.entries()){
    const i=page*d.per+j;
    const g=describeGame(d,i,record);
    assert(g.white&&g.black&&g.event&&g.date);
    assert(g.line.length>=16&&g.line.length<=380);
    assert(g.wr>=2000&&g.br>=2000&&['GM','IM','WGM'].some(t=>g.wt===t||g.bt===t));
    assert(!seen.has(record[0]));seen.add(record[0]);plies+=g.line.length;
    if(j===page||i===test[0]||i===d.rows.length-1){
      const c=replay(g).chapters[0];
      let n=c.root,qs=0;
      for(const san of g.line){if(n.question)qs++;n=n.kids[0];assert.equal(n.san,san)}
      assert(qs>=2);assert(c.root.note.includes('CC BY-SA'));
      const chess=new Chess();chess.loadPgn(toPgn(g));assert.deepEqual(chess.history(),g.line);replays++;
    }
  }
}
assert.equal(plies,d.totalMoves);assert.equal(seen.size,modernCount);
console.log('Modern game index, filters, metadata, varied Academy replays and PGN roundtrips passed',{games:seen.size,plies,replays,years:index.years});


// Verify order caching by counting real typed-array sorts, not imposing a
// machine-dependent timing threshold. Every ordering retains stable ID ties.
const small={d:{rows:[
 [0,1,20260101,2400,2400,1,0,'A00',0,30],
 [0,1,20260103,2300,2300,0,0,'A00',0,16],
 [1,0,20260103,2500,2500,-1,0,'A00',0,20],
 [1,0,20260102,2400,2400,1,0,'A00',0,25]
]},players:['alice','bob'],events:['event'],openings:['opening']};
const originalSort=Uint32Array.prototype.sort;let sortCalls=0;
try{
 Uint32Array.prototype.sort=function(...args){sortCalls++;return originalSort.apply(this,args)};
 assert.deepEqual(searchGames(small,{order:'newest'}),[1,2,3,0]);
 assert.deepEqual(searchGames(small,{order:'newest',result:'1'}),[3,0]);
 assert.deepEqual(searchGames(small,{order:'unknown'}),[1,2,3,0]);
 assert.equal(sortCalls,1);
 assert.deepEqual(searchGames(small,{order:'strength'}),[2,0,3,1]);
 assert.deepEqual(searchGames(small,{order:'strength',color:'black',field:'player',q:'alice'}),[2,3]);
 assert.equal(sortCalls,2);
 assert.deepEqual(searchGames(small,{order:'oldest'}),[0,3,1,2]);
 assert.deepEqual(searchGames(small,{order:'short'}),[1,2,3,0]);
 assert.equal(sortCalls,4);
 for(const order of ['newest','oldest','strength','short'])searchGames(small,{order,q:'absent'});
 assert.equal(sortCalls,4);
}finally{Uint32Array.prototype.sort=originalSort}
console.log('Stable archive order cached once per mode, filtering reuses the ordering.');

// Cross-check the previous per-game implementation. Timings are diagnostic
// only; pass/fail depends on the exact ordered IDs, not on shared runner load.
const fold=text=>String(text).normalize('NFD').replace(/[\u0300-\u036f’'.,]/g,'').toLowerCase();
function reference165({d,players,events,openings},filter={}){
  const {q='',field='all',color='both',result='',year='',min=0,order='newest',playerId=null,openingId=null}=filter;
  const terms=fold(q).trim().split(/\s+/).filter(Boolean);
  const found=[];
  for(const i of orders165[order]){
    const [w,b,day,wr,br,res,o,eco,event]=d.rows[i];
    if(year&&Math.floor(day/10000)!==+year||result!==''&&+result!==res||Math.min(wr,br)<+min)continue;
    if(playerId!==null&&!(color!=='black'&&w===playerId||color!=='white'&&b===playerId)||openingId!==null&&o!==openingId)continue;
    // In player mode all words must belong to the same eligible name.
    if(field==='player'&&terms.length&&!(color!=='black'&&terms.every(t=>players[w].includes(t))||color!=='white'&&terms.every(t=>players[b].includes(t))))continue;
    if(field!=='player'&&terms.length&&!terms.every(t=>{
      const player=color!=='black'&&players[w].includes(t)||color!=='white'&&players[b].includes(t);
      if(field==='player')return player;
      if(field==='event')return events[event].includes(t);
      const opening=openings[o].includes(t)||eco.toLowerCase()===t;
      if(field==='opening')return opening;
      return player||events[event].includes(t)||opening||String(day).startsWith(t);
    }))continue;
    found.push(i);
  }
  return found;
}

const orders165=Object.fromEntries(['newest','strength','oldest','short'].map(order=>[order,searchGames(index,{order})]));
const filters165=['Carlsen','Magnus Carlsen','B90','Nakamura Carlsen','2026','202601','Carlsen 2026','Queen’s Gambit','İstanbul','Open','Open open','Sicilian','notfound','Carlsen B90','Nakamura 2026','a b c d e f g h i j k l m n o p q r s t u v w x y z 1 2 3 4 5 6'].map((q,i)=>({q,order:['newest','short','strength','oldest'][i%4],color:['white','black','both'][i%3]}));
for(const field of ['opening','event','player']){
  for(const q of ['Carlsen','B90','Magnus Carlsen','Open','2026'])filters165.push({q,field,order:'newest'});
}
filters165.push({order:'newest',year:'2026',result:'0',min:2200},{order:'short',q:'Carlsen',playerId:exact.id,color:'black'},{order:'strength',q:'Open',result:'-1',min:2300});
for(const filter of filters165)assert.deepEqual(searchGames(index,filter),reference165(index,filter),JSON.stringify(filter));
const bench165=fn=>{
  const start=performance.now();
  for(const filter of filters165.slice(0,14))fn(index,filter);
  return Math.round(performance.now()-start);
};
const timings165=[[],[]];
for(let n=0;n<5;n++)for(const j of n%2?[1,0]:[0,1])timings165[j].push(bench165([reference165,searchGames][j]));
console.log('Archive search equivalence and benchmark', JSON.stringify({games:index.d.rows.length,filters:filters165.length,queriesPerBatch:14,medianMs:timings165.map(a=>a.sort((x,y)=>x-y)[2])}));
