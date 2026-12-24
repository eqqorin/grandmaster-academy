import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Chess} from '../assets/chess.mjs';
import {pick,position,seenIn,due,catalog} from '../decisions264.mjs';
const sql=readFileSync(new URL('../database/progress263.sql',import.meta.url),'utf8');
const family=id=>catalog.find(c=>c.family===id);
assert.equal(new Set(catalog.map(x=>x.family)).size,18);
assert.equal(new Set(catalog.map(x=>x.fen.split(' ')[0])).size,18);
const mates=g=>g.moves({verbose:true}).filter(m=>m.san.endsWith('#')).map(m=>m.lan);
for(const {family,fen,skill,answers} of catalog){
 const g=new Chess(fen);
 assert.ok(sql.includes("('"+family+"','"+skill+"','{"+answers.join(',')+"}')"),family);
 assert.ok(answers.every(m=>g.moves({verbose:true}).some(x=>x.lan===m)),family);
 if(skill==='finish.mate')assert.deepEqual(mates(g).sort(),[...answers].sort(),family);
 if(skill==='defend.mate'){
  const moves=g.moves({verbose:true}).filter(m=>(family==='dm3'||m.piece==='p')&&!mates(new Chess(m.after)).length);
  assert.deepEqual(moves.map(m=>m.lan).sort(),[...answers].sort(),family);
 }
 if(skill==='knight.fork'){
  const m=g.move(answers[0]);
  assert.ok(m.piece==='n'&&g.isCheck()&&g.board().flat().some(p=>p&&p.color===g.turn()&&'rq'.includes(p.type)&&g.attackers(p.square,m.color).includes(m.to)));
 }
}
const fen='r1bqkb1r/pp1ppppp/2n2n2/2p4Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
const missed=position(fen,'h5e2','h5f7',5);
assert.deepEqual([...missed.answers].sort(),['c4f7','h5f7']);
assert.equal(missed.positive,false);
assert.equal(position(fen,'c4f7','h5f7').positive,true);
const defense=position(family('dm3').fen,'a7a6','g7g6',7);
assert.equal(defense.skill,'defend.mate');
assert.deepEqual([...defense.answers].sort(),[...family('dm3').answers].sort());
const rows=[{fen,side:'w',played:'h5e2',bestU:'h5f7',loss:9},{fen:family('dm3').fen,side:'b',played:'a7a6',bestU:'g7g6',loss:5}];
assert.equal(pick(rows,'b',1810).ply,2);
assert.deepEqual(seenIn(rows),['dm3']);
const check={opens:new Date(48*36e5).toISOString(),closes:new Date(168*36e5).toISOString()};
for(const h of [47,48,100,168,169]){
 assert.equal(!!due([check],h*36e5),h>=48&&h<=168);
 assert.equal(due([{...check,outcome:'miss'}],h*36e5),undefined);
}
console.log('PASS review decisions, equivalent moves, active side, release windows and SQL answer keys');
