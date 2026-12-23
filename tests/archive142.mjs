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
