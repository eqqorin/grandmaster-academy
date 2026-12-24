import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compare,conclusion,mountRetention} from '../retention265.mjs';

test('difference bounds, suppression and no early decision',()=>{
 const arms={A:{y7:100,n7:500},B:{y7:200,n7:500}};
 const result=compare(arms,7);
 assert.ok(Math.abs(result.d-.2)<1e-8&&result.low>.12&&result.high<.28);
 assert.equal(compare({A:{y7:0,n7:9},B:arms.B},7),null);
 assert.match(conclusion({arms,phase:'open'}),/Monitoring/);
 assert.match(conclusion({arms,phase:'stopped'}),/Stopped/);
 assert.match(conclusion({arms,phase:'final'}),/Higher/);
 arms.A.withdrawals=true;
 assert.match(conclusion({arms,phase:'final'}),/opt-out/);
 assert.match(conclusion({arms:{A:{y7:1,n7:20},B:{y7:15,n7:20}},phase:'final'}),/Inconclusive/);
});

test('signals opt-out removes assignment, prevents treatment and keeps controls accessible',async()=>{
 const prior=globalThis.window,store=globalThis.localStorage;
 const calls=[],handlers=new Map();
 let off=false;
 const document={createElement:()=>({ownerDocument:document,children:[],setAttribute(){},append(el){this.children.push(el)}})};
 const root={ownerDocument:document,isConnected:true,classList:{add(){}},children:[],
   replaceChildren(){this.children=[]},append(el){this.children.push(el)}};
 globalThis.window={addEventListener:(name,fn)=>handlers.set(name,fn),removeEventListener:name=>handlers.delete(name)};
 globalThis.localStorage={getItem:()=>off?'1':null};
 try{
  const clear=mountRetention(root,{rpc:async(op,args)=>{
   calls.push([op,args.analytics]);return op==='leave'?{state:'off',ended:true}:{state:'active',test:'review',show:true};
  },current:()=>true,openReview(){}});
  await Promise.resolve();
  assert.equal(root.children.length,2);
  off=true;handlers.get('analyticsChanged265')({});await Promise.resolve();
  assert.deepEqual(calls,[['assign',true],['leave',false]]);
  assert.equal(root.children.length,1);
  assert.match(root.children[0].children[1].textContent,/opted out/);
  clear();assert.equal(root.children.length,0);assert.equal(handlers.size,0);
 }finally{globalThis.window=prior;globalThis.localStorage=store}
});
