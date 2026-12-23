import test from 'node:test';
import assert from 'node:assert/strict';
import {choosePractice187,rememberPractice187} from '../rush-practice187.js';
const row=(rating,phase,key)=>[null,'fen',[],rating,null,phase,key];
test('practice avoids recent positions while keeping the original progressive difficulty band',()=>{
 const pool=[row(400,'opening','a'),row(420,'opening','b'),row(505,'opening','c'),row(900,'opening','d'),row(400,'end','e')];
 assert.equal(choosePractice187(pool,{phase:'opening',recent:['a','b'],random:()=>0})[6],'c');
 assert.equal(choosePractice187(pool,{phase:'opening',used:new Set(['a','b','c']),random:()=>0})[6],'d');
 assert.equal(choosePractice187(pool,{phase:'middle'}),null);
 assert.equal(choosePractice187(pool,{phase:'end',recent:['e'],random:()=>0})[6],'e');
 assert.equal(choosePractice187(pool,{phase:'opening',score:6,random:()=>0})[6],'d');
});
test('practice recent history is bounded and moves repeated keys to the end',()=>{
 const recent=Array.from({length:100},(_,i)=>'p'+i);
 assert.equal(rememberPractice187(recent,'new').length,100);
 assert.equal(rememberPractice187(recent,'p0').at(-1),'p0');
 assert.equal(new Set(rememberPractice187(recent,'p0')).size,100);
});
