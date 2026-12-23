import test from 'node:test';
import assert from 'node:assert/strict';
import {createFairReports} from '../fair-report186.js';
test('pending reports survive rerender, block duplicate writes, and can retry on failure',()=>{
 const reports=createFairReports(),a=reports.start('game-a');
 assert.equal(reports.state('game-a'),'pending');
 assert.equal(reports.start('game-a'),null);
 assert.equal(reports.finish(a,false),true);
 assert.equal(reports.state('game-a'),'failed');
 const b=reports.start('game-a');
 assert.notEqual(b,a);
 assert.equal(reports.finish(a,true),false);
 assert.equal(reports.finish(b,true),true);
 assert.equal(reports.start('game-a'),null);
});
test('a response from another account cannot mutate a fresh session',()=>{
 const reports=createFairReports(),old=reports.start('game-a');
 reports.reset();
 assert.equal(reports.state('game-a'),'idle');
 const fresh=reports.start('game-a');
 assert.equal(reports.finish(old,true),false);
 assert.equal(reports.state('game-a'),'pending');
 assert.equal(reports.finish(fresh,true),true);
 assert.equal(reports.state('game-a'),'sent');
});
