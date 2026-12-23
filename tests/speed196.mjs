import {test} from 'node:test';
import assert from 'node:assert/strict';
import {measurements,clockFilter} from '../speed196.js';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
test('clock correction limits jitter, ignores pushed timestamps and resets per game',()=>{
 const clock=clockFilter();
 assert.equal(clock(25),25);assert.equal(clock(1450),50);
 assert.equal(clock(90,false,true),0);assert.equal(clock(100,true),100);
 assert.equal(clock(Infinity),0);assert.equal(clock(1000,true),500);
});
test('bounded local performance samples and logout',()=>{
 const m=measurements();
 for(let i=1;i<=200;i++)m.note('ack',i);
 m.note('ack',NaN);m.note('ack',-1);
 assert.deepEqual(m.stats('ack'),{last:200,p95:194,count:120});
 m.clear();assert.equal(m.stats('ack').count,0);
});
test('72 cue renders, volume, preference restoration and warm buffer reuse',()=>{
 let starts=0,allocations=0;
 const store=new Map(),samples=[];
 class Audio{
   state='running';sampleRate=44100;currentTime=0;
   createBuffer(_,n){allocations++;const a=new Float32Array(n);samples.push(a);return {getChannelData:()=>a}}
   createBufferSource(){return {connect(){},start(){starts++}}}
   createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}}}
   createOscillator(){return {frequency:{setValueAtTime(){}},connect(){},start(){starts++},stop(){}}}
 }
 const code=readFileSync('sound.js','utf8');
 const labels='move capture castle check warning mateWin mateLoss draw correct incorrect message win loss resignWin resignLoss timeWin timeLoss timeDraw'.split(' ');
 assert.equal(labels.length,18);
 const stub={window:{AudioContext:Audio,addEventListener(){}},document:{readyState:'loading',addEventListener(){}},
  localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},setTimeout:f=>f()};
 for(const name of ['Academy','Walnut','Blitz','Glass']){
   store.set('gm-packs196',JSON.stringify({standard:name,fast:'Blitz'}));
   vm.runInNewContext(code,stub);const sound=stub.window.academySound;
   assert.equal(sound.pack(),name);
   for(const key of labels){let before=starts;sound.play(key);assert.ok(starts>before,key)}
   let before=starts;sound.configure({enabled:false});sound.play('move');assert.equal(starts,before);
   sound.configure({enabled:true,volume:0});sound.play('move');assert.equal(starts,before);
   sound.configure({volume:.5});sound.setFast(true);assert.equal(sound.pack(),'Blitz');
 }
 assert.equal(allocations,32);
 for(const a of samples){assert.ok(a.every(Number.isFinite));assert.ok(a.some(x=>Math.abs(x)>.05))}
});
import {movePipe} from '../live-stream.js';
test('WebSocket resume never duplicates an in-flight or uncertain move',async()=>{

const links=[];
class Socket {
  readyState=0;sent=[];
  constructor(url){links.push(this)}
  open(){this.readyState=1;this.onopen()}
  send(s){this.sent.push(JSON.parse(s))}
  close(){this.readyState=3;this.onclose()}
}
globalThis.WebSocket=Socket;
const pipe=movePipe('wss://fixture.invalid');
pipe.warm('game');links[0].open();const request={id:'game',move:'e2e4',op:'move'};
const ack=pipe.send(request,'fixture');pipe.resume();assert.equal(links.length,1);
assert.equal(pipe.send(request,'fixture'),null);
let n=links[0].sent[0].n;links[0].onmessage({data:JSON.stringify({n,data:{id:'game'}})});
assert.equal((await ack).id,'game');
pipe.resume();assert.equal(links.length,2);links[1].open();
const lost=pipe.send(request,'fixture');links[1].close();await assert.rejects(lost,/delayed/);
pipe.resume();links[2].open();assert.equal(links[2].sent.length,0);pipe.close();

});
