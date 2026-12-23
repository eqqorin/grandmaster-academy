import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatchConnection} from '../connection146.js';
test('failed or disconnected writes require a current authoritative snapshot',()=>{
  let t=100;const c=createMatchConnection(()=>t);
  assert(c.accept({id:'one',version:5,moves:[]},{kind:'read',started:20}));
  assert.equal(c.describe('one',{stream:true}).details,'Last sync 80 ms');
  c.requireSnapshot('one');
  assert(c.blocked('one'));
  assert.equal(c.describe('one').state,'recovering');
  assert.equal(c.describe('one',{reachable:false}).state,'offline');
  assert.equal(c.accept({id:'one',version:4,moves:[]}),false);
  assert(c.blocked('one'));
  t=130;c.accept({id:'one',version:5,moves:[]},{kind:'read',started:100});
  assert(!c.blocked('one'));assert(c.blocked('one',false));
  assert.equal(c.describe('one').details,'Last sync 30 ms');
});
test('measures actual committed move confirmation without inventing ping or timing a rejected move',()=>{
  let t=100;const c=createMatchConnection(()=>t);
  c.accept({id:'one',version:1,moves:[]},{kind:'read',started:25});
  t=200;c.accept({id:'one',version:2,moves:['e2e4']},{kind:'move',move:'e2e4',ply:0,started:150,pushed:true});
  assert.equal(c.describe('one',{stream:true}).details,'Last sync 75 ms · Last move 50 ms');
  t=260;c.accept({id:'one',version:2,moves:['e2e4']},{kind:'move',move:'d2d4',ply:0,started:200});
  assert.equal(c.describe('one').details,'Last sync 75 ms · Last move 50 ms');
  t=60261;assert.equal(c.describe('one').details,'Server-authoritative clock');
  c.accept({id:'two',version:1,moves:[]});assert.equal(c.describe('two').details,'Server-authoritative clock');
});
test('verified stream changes release recovery; transport state alone does not',()=>{
  const c=createMatchConnection(()=>10);c.accept({id:'one',version:1,moves:[]});
  c.requireSnapshot('one');
  assert.equal(c.describe('one',{stream:true}).state,'recovering');
  c.accept({id:'one',version:2,moves:['e2e4']},{pushed:true});
  assert.equal(c.describe('one',{stream:true}).state,'live');
  assert.equal(c.describe('one',{preview:true}).state,'confirming');
  assert.equal(c.describe('one',{result:true}).state,'finished');
  c.reset();assert.equal(c.describe(null).state,'idle');
});
