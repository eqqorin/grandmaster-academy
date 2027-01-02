import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../assets/chess.mjs';
import {readFileSync} from 'node:fs';
import {initSync} from '../src/engine/wasm/gma_engine.js';
import {protocol} from '../src/engine/uci.js';
import {mateStatus,reviewRoot,reviewCollector} from '../review145.js';
const start=new Chess().fen();
const a='info depth 8 multipv 1 score cp 42 pv e2e4 e7e5',b='info depth 8 multipv 2 score cp 30 pv d2d4 d7d5';
test('complete exact-depth groups are verified before becoming completed review rows',()=>{
  let r=reviewCollector(start,8,2);
  r.observe(a);r.observe(b);assert(r.observe('bestmove e2e4'));
  assert.deepEqual(r.finish('bestmove e2e4'),{score:.42,mate:null,best:'e4',u:'e2e4',pv:'e2e4 e7e5',depth:8,runner:{u:'d2d4',score:.30,mate:null,depth:8},lines:['e4 e5','d4 d5']});
  for(const [lines,best] of [[[a],'e2e4'],[[a,b.replace('depth 8','depth 7')],'e2e4'],[[a,b.replace('d2d4 d7d5','e2e4 e7e5')],'e2e4'],[[a,b.replace('d7d5','d7d4')],'e2e4'],[[a,b],'d2d4'],[[a,b.replace('cp 30','cp 30 lowerbound')],'e2e4']]){
    r=reviewCollector(start,8,2);for(const line of lines)r.observe(line);assert.throws(()=>r.finish('bestmove '+best),/complete, verified/);
  }
});
test('forced move and mate scores are checked rather than guessed',()=>{
  let r=reviewCollector(start,8,10,'d2d4');assert.equal(r.count,1);
  r.observe('info depth 8 score cp 30 pv d2d4 d7d5');assert.equal(r.finish('bestmove d2d4').score,.30);
  assert.throws(()=>r.finish('bestmove e2e4'),/complete, verified/);
  const mate='7k/5Q2/6K1/8/8/8/8/8 w - - 0 1';
  r=reviewCollector(mate,8,1);r.observe('info depth 8 score mate 1 pv f7f8');
  assert.equal(r.finish('bestmove f7f8').mate,1);
});
test('position command retains repetition and custom start FEN, rejects inconsistent history',()=>{
  const g=new Chess(),past=['g1f3','g8f6','f3g1','f6g8','g1f3','g8f6','f3g1'];
  past.forEach(m=>g.move(m));
  const cmd=reviewRoot(start,past,g.fen());
  assert.equal(cmd,'position fen '+start+' moves '+past.join(' '));
  assert.throws(()=>reviewRoot(start,past,start),/history/);
  assert.throws(()=>reviewRoot(start,['bad']),/Invalid/);
  const custom='7k/5Q2/6K1/8/8/8/8/8 w - - 0 42';
  assert.equal(reviewRoot(custom,[]),'position fen '+custom);
});

test('verified display data includes SAN and the full legal count independent of MultiPV',()=>{
  const r=reviewCollector(start,8,2);
  r.observe(a);r.observe(b);
  const plain=r.finish('bestmove e2e4');
  const {variation,legalCount,...rest}=r.finish('bestmove e2e4',true);
  assert.deepEqual(rest,plain);
  assert.deepEqual(variation,['e4','e5']);
  assert.equal(legalCount,20);
  const forced=reviewCollector(start,8,3,'d2d4');
  forced.observe('info depth 8 score cp 1 pv d2d4');
  assert.throws(()=>forced.finish('bestmove e2e4',true),/complete, verified/);
});

test('display truncation never accepts an invalid continuation beyond ply twelve',()=>{
  const r=reviewCollector(start,8,1);
  const loop='g1f3 g8f6 f3g1 f6g8 ';
  r.observe('info depth 8 score cp 0 pv '+loop.repeat(3)+'e2e4');
  assert.deepEqual(r.finish('bestmove g1f3',true).variation,Array(3).fill(['Nf3','Nf6','Ng1','Ng8']).flat());
  r.observe('info depth 8 score cp 0 pv '+loop.repeat(3)+'e2e5');
  assert.throws(()=>r.finish('bestmove g1f3',true),/complete, verified/);
});

test('UCI lines preserve castling, en passant, both colors and all promotions',()=>{
  const cases=[
    [start,'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 e1g1'],
    [start,'e2e4 a7a6 e4e5 d7d5 e5d6'],
    ['r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1','e8c8'],
    ...[...'qrbn'].flatMap(p=>[
      ['7k/P7/8/8/8/8/8/4K3 w - - 0 1','a7a8'+p],
      ['4k3/8/8/8/8/8/p7/7K b - - 0 1','a2a1'+p]
    ])
  ];
  for(const [fen,line] of cases){
    const game=new Chess(fen),words=line.split(' '),r=reviewCollector(fen,8,1);
    const expected=words.map(u=>game.move(u).san);
    r.observe('info depth 8 score cp 0 pv '+line);
    assert.deepEqual(r.finish('bestmove '+words[0],true).variation,expected);
  }
  for(const [fen,move] of [[start,'e2e4q'],[cases[3][0],'a7a8']]){
    const r=reviewCollector(fen,8,1);
    r.observe('info depth 8 score cp 0 pv '+move);
    assert.throws(()=>r.finish('bestmove '+move,true),/complete, verified/);
  }
});

test('Crownforge review counts down a real forced line and names the winner',()=>{
  initSync({module:readFileSync(new URL('../src/engine/wasm/gma_engine_bg.wasm',import.meta.url))});
  let collector, result;
  const send=protocol(message=>{
    if(collector.observe(message))result=collector.finish(message,true);
  });
  function search(game,forced='',expected=4){
    collector=reviewCollector(game.fen(),expected,1,forced);
    send('position fen '+game.fen());
    send('go depth 4'+(forced?' searchmoves '+forced:''));
    return result;
  }
  const game=new Chess('7k/8/5K2/8/8/8/8/5Q2 w - - 0 1');
  const top=search(game);
  assert.equal(top.mate,2);
  const row={side:'w',bestMate:top.mate,playedMate:top.mate};
  assert.equal(mateStatus(row,'before',-1,game),'White mates in 2');
  const labels=top.variation.map((san,i)=>{
    game.move(san);
    return mateStatus(row,'best',i,game);
  });
  assert.deepEqual(labels,['White mates in 1','White mates in 1','Checkmate · White wins']);
  const missed=new Chess('7k/5Q2/6K1/8/8/8/8/8 w - - 0 1');
  const win=search(missed);
  assert.equal(win.depth,1);
  assert.equal(win.mate,1);
  assert.throws(()=>search(missed,'f7f3'),/complete, verified/);
  const played=search(missed,'f7f3',win.depth);
  assert.equal(played.depth,win.depth);
  assert.equal(played.mate,null);
  missed.move(played.u);
  assert.match(mateStatus({bestMate:win.mate,best:win.best},'played',-1,missed),/Missed mate in 1 with Q.*#/);
});

test('Black mate threat, played checkmate and stalemate are distinct',()=>{
  const game=new Chess();
  for(const move of ['f3','e5','g4'])game.move(move);
  const row={side:'w',playedMate:-1};
  assert.equal(mateStatus(row,'played',-1,game),'Black mates in 1');
  game.move('Qh4#');
  assert.equal(mateStatus(row,'reply',-1,game),'Checkmate · Black wins');
  assert.equal(mateStatus({},'played',-1,game),'Checkmate · Black wins');
  assert.equal(mateStatus(row,'played',-1,new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')),'');
});
