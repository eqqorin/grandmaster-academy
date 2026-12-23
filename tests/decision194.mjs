import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../assets/chess.mjs';
import {caseIds,prepareCase,firstAnswer,nextCase,score} from '../decision194.js';
test('each decision is legal, with exactly one verified correct option and truthful feedback',()=>{
  for(const id of caseIds){
    const c=prepareCase(id),g=new Chess(c.fen),h=new Chess(c.hypothetical);
    assert(!g.inCheck()&&!h.inCheck());
    assert.notEqual(g.turn(),h.turn());
    assert.equal(c.threats.length,3);assert.equal(c.defenses.length,3);
    for(const option of c.threats){
      const t=new Chess(c.hypothetical);t.move(option.move);
      assert.equal(t.isCheckmate(),option.correct,id+' '+option.move);
      assert(!/[+#]/.test(option.label));
    }
    for(const option of c.defenses){
      const d=new Chess(c.fen);d.move(option.move);
      const replies=d.moves({verbose:true}).filter(m=>m.san.endsWith('#'));
      assert.equal(replies.length===0,option.correct,id+' '+option.move);
      if(!option.correct){assert(replies.some(m=>m.san===option.reply));d.move(option.reply);assert(d.isCheckmate())}
    }
    assert.equal(c.threats.filter(o=>o.correct).length,1);
    assert.equal(c.defenses.filter(o=>o.correct).length,1);
  }
});
test('first submissions are immutable, incomplete cases preferred, replay separate from score',()=>{
  const id=caseIds[0],empty={};
  let state=firstAnswer(empty,id,'threat',false);
  assert.deepEqual(empty,{});assert.equal(nextCase(state),id);
  assert.equal(firstAnswer(state,id,'threat',true),state);
  state=firstAnswer(state,id,'defense',true);
  assert.equal(nextCase(state),caseIds[1]);
  assert.deepEqual(score(state),{correct:1,attempts:2,total:caseIds.length*2});
  assert.equal(nextCase(state,[caseIds[1]]),caseIds[2]);
  assert.throws(()=>firstAnswer(state,'unknown','threat',true));
});
