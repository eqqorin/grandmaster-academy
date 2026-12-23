import test from 'node:test';
import assert from 'node:assert/strict';
import {probeScore,replyBand} from '../adaptive172.js';

test('a principal evaluation sets the band, bounds and secondary lines do not',()=>{
  let score=null;
  for(const line of ['info depth 6 multipv 1 score cp -96 nodes 12',
    'info depth 7 multipv 2 score cp -270 nodes 20',
    'info depth 8 score cp 600 upperbound','info score cp 203 lowerbound',
    'info nodes 20','bestmove a2a3'])score=probeScore(line,score);
  assert.equal(score,-96);
  assert.equal(replyBand(score).skill,9);
});
test('a winning bot softens its reply and a trailing bot challenges the player',()=>{
  assert.deepEqual([-500,-220,-219,-90,-89,0,89,90,219,220,500].map(cp=>replyBand(cp).skill),[14,14,9,9,5,5,5,2,2,0,0]);
  assert.equal(replyBand(probeScore('info score mate 3')).skill,0);
  assert.equal(replyBand(probeScore('info score mate -2')).skill,14);
  assert.equal(replyBand(probeScore('bestmove e2e4')).skill,5);
  assert.equal(replyBand(NaN).skill,5);
});
