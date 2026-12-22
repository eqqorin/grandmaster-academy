// node --test tests/progress141.mjs
// Synthetic reviews only. Replay against the same chess.js used on the board.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../assets/chess.mjs';
import {books} from '../books.js?v=65';
import {sections} from '../courses.js?v=83';
import {chapter,append} from '../studio-tree140.js';
import {
  bookIndex,compareOpening,bookQuiz,puzzleSet,checkPuzzle,archive,stats,
  tiers,master,topics,pathPlan
} from '../progress141.js';

const start=new Chess().fen(),day=21000;
const position=fen=>fen.split(' ').slice(0,4).join(' ');
function rows(moves,fen=start){
  const g=new Chess(fen);
  return moves.split(' ').map(s=>{
    const m=g.move(s);
    return {fen:m.before,side:m.color,san:m.san,played:m.lan};
  });
}
const line=(pgn,side='w',name='Prepared')=>({pgn,side,name});
test('repertoire combines legal study branches and own-color lines, without mutating either',()=>{
  const c=chapter('Replies',start,['e4','c5']);
  append(c.root.kids[0],'e5');
  c.root.kids.unshift({san:'e5',kids:[]}); // invalid sibling is ignored
  const inputs=[[line('1. d4 d5'),line('1. c4 e5','b'),line('not PGN')],[{title:'Sicilian',chapters:[c]}]];
  const copy=structuredClone(inputs);
  const book=bookIndex(...inputs,'w');
  const game=rows('e4 e5 Nf3');
  assert.deepEqual([...book.get(position(start)).keys()].sort(),['d4','e4']);
  assert.deepEqual([...book.get(position(game[1].fen)).keys()].sort(),['c5','e5']);
  assert.equal(book.get(position(game[1].fen)).get('c5'),'Sicilian');
  assert.deepEqual(inputs,copy);
  const same=compareOpening(book,game,'w');
  assert.equal(same.first,undefined);
  assert.equal(same.matched,2); // no invented departure beyond the saved line
  assert.equal(same.last,1);
  assert.equal(same.back,-1);
  const black=bookIndex(inputs[0],[],'b');
  assert.deepEqual([...black.get(position(start)).keys()],['c4']);
});
test('deviations distinguish player and opponent, recover after transposition and quiz all prepared choices',()=>{
  const book=bookIndex([line('1. Nf3 d5 2. d4 Nf6 3. c4'),line('1. e4 e5')],[],'w');
  const game=rows('d4 d5 Nf3 Nf6 c4');
  const {first,back,matched}=compareOpening(book,game,'w');
  assert.equal(first.i,0);
  assert.equal(first.own,true);
  assert.equal(first.m.san,'d4');
  assert.equal(back,3);
  assert.equal(matched,2);
  const [c]=bookQuiz(first).chapters;
  assert.equal(c.fen,start);
  assert.match(c.root.question,/prepare/);
  assert.deepEqual(c.root.kids.map(k=>k.san).sort(),['Nf3','e4']);
  for(const child of c.root.kids){
    assert.match(child.note,/played d4/);
    assert.ok(new Chess(c.fen).moves().includes(child.san));
  }
  const opponent=compareOpening(book,rows('e4 c5 Nf3'),'w');
  assert.equal(opponent.first.own,false);
  assert.equal(opponent.first.i,1);
  assert.deepEqual(opponent.first.options,['e5']);
  assert.equal(opponent.back,-1);
});
test('position matching ignores clocks but retains turn, castling and usable en passant rights',()=>{
  const book=bookIndex([line('1. e4 e5')],[],'w');
  const match=fen=>compareOpening(book,[{fen,side:'w',san:'e4'}],'w').matched;
  assert.equal(match(start.replace('0 1','31 49')),1);
  assert.equal(match(start.replace('KQkq','KQ')),0);
  assert.equal(match(start.replace(' w ',' b ')),0);
  const ep=rows('e4 Nf6 e5 d5 exd6').at(-1);
  const epBook=bookIndex([], [{title:'Special moves',chapters:[chapter('En passant',ep.fen,['exd6'])]}],'w');
  assert.match(ep.fen,/ d6 /);
  assert.equal(compareOpening(epBook,[ep],'w').matched,1);
  assert.equal(compareOpening(epBook,[{...ep,fen:ep.fen.replace(' d6 ',' - ')}],'w').matched,0);
});

const card=(overrides={})=>({fen:start,san:'f3',bestU:'e2e4',theme:'Improve',reply:'e5',
  playedLine:['f3','e5','g4','Qh4#'],line:['e4','c5','Nf3','d6','d4','cxd4'],...overrides});
function replay(item){
  const g=new Chess(item.c.fen),sans=[],questions=[];
  let n=item.c.root;
  while(n.kids.length){
    assert.equal(n.kids.length,1);
    assert.equal(Boolean(n.question),sans.length%2===0);
    if(n.question)questions.push(g.fen());
    n=n.kids[0];
    assert.ok(g.moves().includes(n.san),n.san+' must be a legal move');
    sans.push(g.move(n.san).san);
  }
  assert.equal(item.steps,questions.length);
  assert.equal(sans.length,2*item.steps-1);
  return {sans,questions};
}
test('puzzles train only engine replies, never the played losing move or its refutation',()=>{
  const c=card();
  const [item]=puzzleSet([c],day);
  assert.equal(item.card,c);
  assert.deepEqual(replay(item).sans,['e4','c5','Nf3','d6','d4']);
  assert.match(item.c.root.kids[0].note,/played f3.*expects c5/);
  for(const moves of [undefined,[],c.playedLine,['e4','e5'],['e4','c5','illegal','Nc6','Bb5']]){
    const [fallback]=puzzleSet([card({line:moves})],day);
    assert.deepEqual(replay(fallback).sans,['e4']);
  }
  const [prefix]=puzzleSet([card({line:['e2e4','c7c5','g1f3','d7d6','e2e4']})],day);
  assert.deepEqual(replay(prefix).sans,['e4','c5','Nf3']);
  assert.deepEqual(puzzleSet([card({fen:'bad'}),card({bestU:'e2e5'}),card({san:'e4'})],day),[]);
});
test('no null or pass moves are accepted as real puzzle moves',()=>{
  for(const invalid of [null,'--']){
    assert.deepEqual(puzzleSet([card({bestU:invalid})],day),[]);
    const [prefix]=puzzleSet([card({line:['e4',invalid,'Nf3']})],day);
    assert.deepEqual(replay(prefix).sans,['e4']);
  }
});
test('black training lines, underpromotion and checkmate end on a learner decision',()=>{
  const black=rows('e4 c5')[1];
  const [b]=puzzleSet([card({fen:black.fen,bestU:'c7c5',san:'a6',line:['c7c5','g1f3','d7d6']})],day);
  assert.match(b.c.title,/Black/);
  assert.deepEqual(replay(b).sans,['c5','Nf3','d6']);
  const [p]=puzzleSet([card({fen:'8/P7/2k5/8/8/8/8/5K2 w - - 0 48',bestU:'a7a8r',san:'Kf2',line:['a7a8r']})],day);
  assert.deepEqual(replay(p).sans,['a8=R']);
  const mate=rows('f3 e5 g4 Qh4#').at(-1);
  const [m]=puzzleSet([card({fen:mate.fen,bestU:mate.played,san:'Nc6',line:['Qh4#','f4','a5']})],day);
  assert.deepEqual(replay(m).sans,['Qh4#']);
});
test('prioritize overdue, then new, then early reviews with theme, count and position deduplication',()=>{
  const g=new Chess(),cards=[];
  for(const move of ['e4','e5','Nf3','Nc6','Bc4','Nf6']){
    const m=g.move(move);
    cards.push(card({fen:m.before,bestU:m.lan,san:new Chess(m.before).moves().find(s=>s!==m.san),line:[m.san]}));
  }
  Object.assign(cards[0],{solved:1,dueDay:day+1});
  Object.assign(cards[1],{solved:1,dueDay:day});
  Object.assign(cards[3],{solved:1,dueDay:day-2});
  Object.assign(cards[4],{theme:'Defense'});
  const duplicate={...cards[3],fen:cards[3].fen.replace(/\d+ \d+$/,'18 36'),dueDay:day+3};
  const input=[...cards,duplicate],snapshot=structuredClone(input);
  assert.deepEqual(puzzleSet(input,day).map(x=>x.card),[cards[3],cards[1],cards[2],cards[4],cards[5]]);
  assert.deepEqual(puzzleSet(input,day,'Improve',10).map(x=>x.rank),[0,0,1,1,2]);
  assert.deepEqual(puzzleSet(input,day,'Defense',1).map(x=>x.card),[cards[4]]);
  assert.deepEqual(puzzleSet(input,day,'None'),[]);
  assert.deepEqual(input,snapshot);
});
test('completion is per chapter, waits for every decision, remembers assistance and credits only once',()=>{
  const items=[puzzleSet([card()],day)[0],puzzleSet([card({line:['e4']})],day)[0]];
  const completed=[],answer=checkPuzzle(items,(c,assisted)=>completed.push([c,assisted]));
  const [a,b,c]=replay(items[0]).questions;
  const play=(chapterIndex,fen,success=true)=>answer({chapterIndex,fen,success});
  play(55,a);play(0,a);play(0,a);play(0,b,false);play(0,b);
  assert.equal(completed.length,0);
  play(1,a);play(1,a,false);play(0,c);play(0,c);
  assert.deepEqual(completed,[[items[1].card,false],[items[0].card,true]]);
});

const review=(source,n=10,score=80,extra={})=>({source,day,all:{n,score},moves:'e2e4 c7c5',blunders:1,...extra});
test('archive replaces re-reviewed evidence by source, preserves date, omits example and expires old records',()=>{
  const demo=rows(books[0].line).map(r=>r.played).join(' ');
  const previous=archive(null,[review('one',4,75,{day:day-10}),review('old',6,15,{day:day-729})],{3000:1250},day);
  const prior=structuredClone(previous);
  const updates=[review('one',8,92,{side:'b'}),review('two'),review('example',9,90,{moves:demo}),
    review('empty',0),review('future',8,82,{day:day+99}),review('ancient',2,45,{day:day-888})];
  const saved=archive(previous,updates,{3001:1280,3000:null,2800:1100},day+1);
  assert.deepEqual(saved.games.map(r=>r[0]),['two','one']);
  assert.deepEqual(saved.games[1].slice(0,5),['one',day-10,1,8,92]);
  assert.deepEqual(saved.weeks,{3000:1250,3001:1280});
  assert.deepEqual(archive(saved,updates,{},day+1),saved);
  assert.deepEqual(previous,prior);
});
test('archive limits size to the 2,000 newest reviews without dropping the inclusive cutoff',()=>{
  const rows=Array.from({length:2001},(_,i)=>review('game'+i,1,90,{day:day-(i===0?729:0)}));
  assert.equal(archive(null,[rows[0]],{},day).games.length,1);
  const kept=archive(null,rows,{},day).games;
  assert.equal(kept.length,2000);
  assert.ok(!kept.some(row=>row[0]==='game0'));
});
test('statistics weight each phase by move count, with exact disjoint time windows',()=>{
  const saved=archive(null,[review('1',1,10,{opening:{n:1,score:10},blunders:2}),
    review('2',9,90,{day:day-6,opening:{n:3,score:90},endgame:{n:4,score:75}}),
    review('3',3,46,{day:day-7})],{},day);
  assert.deepEqual(stats(saved.games,day,7),{count:2,accuracy:82,opening:70,endgame:75,blunders:1.5});
  assert.deepEqual(stats(saved.games,day-7,7),{count:1,accuracy:46,opening:null,endgame:null,blunders:1});
  assert.deepEqual(stats(saved.games,day-14,7),{count:0,accuracy:null,opening:null,endgame:null,blunders:null});
});

const units=i=>sections[i].groups.flatMap(g=>g[1]);
const solved=(tier,ids)=>Object.fromEntries(ids.map(i=>[tier===3?'master141'+master[i][0]:'unit'+i,'2026-01-01']));
const empty={count:0,accuracy:null,opening:null,endgame:null};
test('adaptive level thresholds, overrides and promotion through completed tiers',()=>{
  assert.deepEqual(tiers,['Beginner','Intermediate','Advanced','Master']);
  for(const [rating,index] of [[400,0],[799,0],[800,1],[1399,1],[1400,2],[1999,2],[2000,3]])
    assert.equal(pathPlan({},empty,rating,'auto').tier,index);
  assert.equal(pathPlan({},empty,2300,'Beginner').tier,0);
  assert.equal(pathPlan({},empty,500,'Master').tier,3);
  assert.equal(pathPlan({},empty,900,'unknown').tier,1);
  const wins={};
  for(let t=0;t<3;t++){
    Object.assign(wins,solved(t,units(t)));
    assert.equal(pathPlan({wins},empty,500,'auto').tier,t+1);
  }
  const selected=pathPlan({wins},empty,500,'Beginner');
  assert.equal(selected.pending.length,0);
  assert.match(selected.reason,/refresher/);
});
test('two weak reviews and repeated misses adapt the next lesson while clean solves remove retries',()=>{
  const weak={count:2,accuracy:80,opening:60,endgame:48};
  assert.equal(pathPlan({},{...weak,count:1},500).next,0);
  const focus=pathPlan({},weak,500);
  assert.ok([3,4,5,7].includes(focus.next));
  assert.match(focus.reason,/endgame/);
  assert.equal(pathPlan({},{...weak,opening:40},500).next,1);
  const tries={unit10:{errors:3}};
  assert.equal(pathPlan({tries},empty,1000).next,10);
  tries.unit9={errors:2};
  assert.equal(pathPlan({tries},empty,1000).tier,0);
  assert.equal(pathPlan({tries},empty,1000,'Intermediate').tier,1);
  const after=pathPlan({tries,wins:solved(1,[10])},empty,1000);
  assert.equal(after.tier,1);
  assert.equal(after.next,9);
  assert.match(after.reason,/Retry/);
});
test('all twelve master lines replay legally, remain distinct and gate the final assessment',()=>{
  assert.equal(master.length,12);
  assert.equal(topics.length,master.length);
  assert.equal(new Set(master.map(m=>m[0])).size,master.length);
  for(const [i,[id,fen,moves,rating]] of master.entries()){
    assert.ok(rating>=2900 && topics[i].every(Boolean));
    const g=new Chess(fen);
    assert.ok(moves.length>=7 && moves.length%2===1,id);
    for(const move of moves){
      assert.ok(g.moves({verbose:true}).some(m=>m.lan===move),id+' '+move);
      g.move(move);
    }
  }
  const tries={['master141'+master[11][0]]:{errors:5}};
  assert.ok(pathPlan({tries},empty,2200).next<9);
  const wins=solved(3,Array.from({length:9},(_,i)=>i));
  const finals=pathPlan({wins,tries},empty,2200);
  assert.equal(finals.next,11);
  assert.deepEqual(finals.pending,[9,10,11]);
  assert.match(finals.reason,/Final assessment/);
  Object.assign(wins,solved(3,finals.pending));
  assert.equal(pathPlan({wins},empty,2200).pending.length,0);
});

test('puzzle completion persists in the training profile alongside reports, with no early replay credit',async t=>{
  let now=day,signals=0;
  t.mock.method(Date,'now',()=>now*86400000);
  const store=new Map(),profile='progress-fixture',key='gm-drills66:'+profile;
  const setGlobal=(k,v)=>{
    const prior=Object.getOwnPropertyDescriptor(globalThis,k);
    Object.defineProperty(globalThis,k,{configurable:true,writable:true,value:v});
    t.after(()=>{if(prior)Object.defineProperty(globalThis,k,prior);else delete globalThis[k]});
  };
  setGlobal('academyLocalProfile',profile);
  setGlobal('window',new EventTarget());
  setGlobal('localStorage',{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)});
  window.addEventListener('recallChanged',()=>signals++);
  store.set(key,JSON.stringify({cards:[card()]}));
  const training=await import('../training.js?progress141-test');
  const snapshot=archive(null,[review('source')],{3000:1200},day);
  training.reportHistory141(snapshot);
  const saved=()=>JSON.parse(store.get(key));
  function solve(assisted=false){
    const items=puzzleSet(training.drills(),now);
    const answer=checkPuzzle(items,training.complete);
    const questions=replay(items[0]).questions;
    const prior=signals;
    for(const [i,fen] of questions.entries()){
      assert.equal(signals,prior,'no credit before the last decision');
      answer({chapterIndex:0,fen,success:!(assisted && i===1)});
    }
  }
  solve(true);
  assert.equal(saved().cards[0].firstWin,false);
  assert.equal(saved().cards[0].repetitions,0);
  assert.equal(saved().cards[0].dueDay,day+1);
  assert.equal(saved().actions.drill,1);
  solve(); // well before tomorrow
  assert.equal(signals,1);
  assert.equal(saved().cards[0].repetitions,0);
  for(const [repetitions,delay] of [[1,1],[2,3],[3,7],[4,null]]){
    now=saved().cards[0].dueDay;
    solve();
    assert.equal(saved().cards[0].repetitions,repetitions);
    assert.equal(saved().cards[0].dueDay,delay==null?null:now+delay);
  }
  assert.equal(signals,5);
  assert.deepEqual(saved().history141,snapshot);
  const restored=await import('../training.js?progress141-reload');
  assert.deepEqual(restored.reportHistory141(),snapshot);
  assert.deepEqual(restored.recallQueue(),[]);
  assert.equal(store.size,1);
});
