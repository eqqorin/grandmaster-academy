import test from 'node:test';
import assert from 'node:assert/strict';
import {createReadDeadline} from '../read-deadline178.js';
function fixture(){
  let t=0, id=0;
  const handles=new Map(), cancelled=[];
  const deadline=createReadDeadline(()=>t,(fn,ms)=>{const n=++id;handles.set(n,{fn,due:t+ms});return n},n=>{cancelled.push(handles.get(n)?.fn);handles.delete(n)});
  function advance(ms){t+=ms;for(const [n,x] of [...handles])if(x.due<=t&&handles.delete(n))x.fn()}
  return {deadline,advance,handles,cancelled};
}
test('a heartbeat or ordinary poll cannot postpone an urgent read',()=>{
  const x=fixture(), seen=[];
  x.deadline.schedule(100,()=>seen.push('urgent'),{key:'a',urgent:true});
  x.advance(50);
  assert.equal(x.deadline.schedule(12000,()=>seen.push('slow'),{key:'a'}),false);
  x.advance(50);assert.deepEqual(seen,['urgent']);assert.equal(x.handles.size,0);
});
test('duplicate hints do not continually reset their original deadline',()=>{
  const x=fixture();let n=0;
  x.deadline.schedule(450,()=>n++,{key:'a',urgent:true});
  for(let i=0;i<8;i++){x.advance(50);x.deadline.schedule(450,()=>n++,{key:'a',urgent:true});}
  assert.equal(n,0);assert.equal(x.handles.size,1);x.advance(50);assert.equal(n,1);
});
test('urgent callback replaces periodic but never moves deadline later',()=>{
  const x=fixture(), seen=[];
  x.deadline.schedule(100,()=>seen.push('periodic'),{key:'a'});
  x.advance(50);x.deadline.schedule(750,()=>seen.push('urgent'),{key:'a',urgent:true});
  x.advance(50);assert.deepEqual(seen,['urgent']);
});
test('a genuinely earlier notification preempts later maintenance',()=>{
  const x=fixture(), seen=[];
  x.deadline.schedule(12000,()=>seen.push('periodic'),{key:'a'});
  x.deadline.schedule(0,()=>seen.push('urgent'),{key:'a',urgent:true});
  x.cancelled[0]();x.advance(0);assert.deepEqual(seen,['urgent']);x.advance(12000);assert.equal(seen.length,1);
});
test('match switches and explicit cancellation invalidate queued timers',()=>{
  const x=fixture(), seen=[];
  x.deadline.schedule(0,()=>seen.push('old'),{key:'a',urgent:true});
  x.deadline.schedule(900,()=>seen.push('new'),{key:'b'});
  x.cancelled[0]();x.advance(100);x.deadline.cancel();x.cancelled[1]();x.advance(1000);
  assert.deepEqual(seen,[]);assert.equal(x.handles.size,0);
});
test('an urgent reconciliation is not replaced by periodic work',()=>{
  const x=fixture(), seen=[];
  x.deadline.schedule(450,()=>seen.push('urgent'),{key:'a',urgent:true});
  x.deadline.schedule(0,()=>seen.push('periodic'),{key:'a'});
  x.advance(0); assert.deepEqual(seen,[]);x.advance(450);assert.deepEqual(seen,['urgent']);
});
