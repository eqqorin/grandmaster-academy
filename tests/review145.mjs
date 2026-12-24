import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../assets/chess.mjs';
import {reviewRoot,reviewCollector} from '../review145.js';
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
