import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeReviewSample195} from '../review-sample195.js';
test('incomplete and invalid phase metrics are excluded without treating missing data as zero',()=>{
  const rows=[
    {all:{n:6,score:80},opening:{n:6,score:60},blunders:1},
    {all:{n:6,score:80},opening:{n:6,score:80},blunders:1},
    {all:{n:2,score:50},opening:{n:0,score:0},endgame:{n:2,score:50}},
    {all:{n:3,score:NaN},opening:{n:-4,score:10},endgame:{n:1,score:120},blunders:-1}
  ];
  assert.deepEqual(summarizeReviewSample195(rows,800),{games:4,accuracy:76,opening:70,endgame:50,blunders:1,rating:800});
  assert.deepEqual(summarizeReviewSample195([{all:{n:2,score:0}}]),{games:1,accuracy:0,opening:null,endgame:null,blunders:null,rating:null});
  assert.deepEqual(summarizeReviewSample195([]),{games:0,accuracy:null,opening:null,endgame:null,blunders:null,rating:null});
});
