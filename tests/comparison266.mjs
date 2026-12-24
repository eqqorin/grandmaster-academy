import test from 'node:test';
import assert from 'node:assert/strict';
import {counts266,labels266} from '../comparison266.mjs';
test('each ply belongs to one player and one category, including forced moves',()=>{
 const rows=labels266.map(([label],i)=>({label,side:i%2?'w':'b',quality:label==='Forced'?null:100}));
 const values=counts266(rows);
 assert.deepEqual(values.map(p=>p.accuracy),['100.0%','100.0%']);
 for(const p of values){
  assert.equal(Object.values(p.counts).reduce((a,b)=>a+b,0),p.all);
  assert.equal(p.decisions,p.all-p.counts.Forced);
 }
 for(const [label] of labels266)assert.equal(values[0].counts[label]+values[1].counts[label],1);
});
test('no invented zero for a missing side or only forced replies',()=>{
 const rows=[{label:'Forced',quality:null,side:'b'}];
 assert.deepEqual(counts266(rows).map(x=>x.accuracy),['—','—']);
 rows.push({label:'Miss',quality:22,side:'w'},{label:'Good',quality:91,side:'w'},{label:'Forced',quality:null,side:'w'});
 assert.deepEqual(counts266(rows).map(x=>x.accuracy),['56.5%','—']);
});
