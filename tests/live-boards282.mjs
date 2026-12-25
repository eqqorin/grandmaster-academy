import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gameSaves,followBoards} from '../handoff280.js';
import {setTimeout as delay} from 'node:timers/promises';
const make=call=>{
 const map=new Map(),store={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 return gameSaves({owner:'alice',active:()=>true,store,call});
};
test('a pending or newly committed local move invalidates a delayed remote response',async()=>{
 let finish;
 const s=make(async args=>args.ticket?{ack:args.ticket}:new Promise(resolve=>finish=resolve));
 const key=s.writer({id:'g',rev:'one'});
 let applied=false;
 const wait=s.pull(key,()=>true,()=>{applied=true});
 await s.save(key,{moves:['e2e4']},()=>{});
 finish([{id:'g',rev:'old',board:{moves:[]}}]);await wait;
 assert.equal(applied,false);
});
test('socket hint fetches only the open board, suppresses echoes and drops late updates',async()=>{
 const events=new EventTarget();
 globalThis.window=events;globalThis.document=events;
 let socket,topic,reads=0,received=[];
 globalThis.WebSocket=class{
  constructor(){socket=this;this.readyState=1;queueMicrotask(()=>this.onopen())}
  send(raw){topic=JSON.parse(raw).topic}
  close(){this.closed=true;this.onclose?.()}
 };
 let cloud={id:'g',rev:'one',board:{moves:['e2e4']}};
 const s=make(async args=>{reads++;assert.equal(args.game_id,'g');return [cloud]});
 const key=s.writer(cloud);
 followBoards({saves:s,online:()=>true,el:()=>({isConnected:true}),project:'https://example.invalid',publishable:'fixture'});
 s.follow('arena',key,()=>true,row=>{received.push(row.board.moves);return true});
 try{
  await delay(30);assert.equal(reads,1);
  assert.equal(topic,'realtime:practice282-g');
  const notify=()=>socket.onmessage({data:JSON.stringify({topic,event:'broadcast',payload:{event:'refresh',moves:['forged']}})});
  cloud={id:'g',rev:'two',board:{moves:['e2e4','e7e5']}};
  notify();notify();await delay(250);assert.deepEqual(received,[cloud.board.moves]);
  notify();await delay(245);assert.equal(received.length,1);
  events.hidden=true;events.dispatchEvent(new Event('visibilitychange'));assert.ok(socket.closed);
  const count=reads;notify();await delay(30);assert.equal(reads,count);
  events.hidden=false;events.dispatchEvent(new Event('visibilitychange'));await delay(30);assert.ok(reads>count);
 }finally{s.follow('arena',null)}
});