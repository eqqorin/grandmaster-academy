// node --test tests/coach142.mjs. All chess analysis uses the shipped WASM.
// Only the optional browser language model is substituted in its contract test.
import assert from 'node:assert/strict';
import test from 'node:test';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {Chess} from '../assets/chess.mjs';
import {question,mountCoach} from '../coach140.js';
import {dialogueMemory,localInterpret,contrast,idea} from '../dialogue142.js';

const opening=()=>{const g=new Chess();for(const m of ['e4','e5','Nf3','Nc6'])g.move(m);return g};
const pair=['f1c4','f1b5'],ctx={moves:pair,pick:1};
const store=()=>{
  const rows=new Map();
  return {getItem:k=>rows.get(k),setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};
};
test('compare legal SAN, UCI, castling, underpromotion and moves named in words',()=>{
  const g=opening(),before=g.fen();
  for(const q of ['Compare Bc4 with Bb5','Is Bc4 better than Bb5?','Bc4 versus Bb5','bc4 vs bb5','f1c4 or f1b5','bishop to c4 or bishop to b5']){
    assert.deepEqual(question(g,q),{type:'compare',moves:pair,detail:'both'},q);
  }
  assert.equal(g.fen(),before);
  assert.deepEqual(question(g,'Bb5 or Bc4').moves,pair.slice().reverse());
  assert.deepEqual(question(g,'What if I play Bb5 and they play a6?'),{type:'line',moves:['f1b5','a7a6']});
  for(const q of ['Bc4 vs Bc4','Bc4 vs e5','Bc4 vs Bb5 vs d4','Bc4 or Ba7','After Bb5 then a5 then a6'])assert.equal(question(g,q).type,'clarify',q);
  const castles=new Chess('4k3/8/8/8/8/8/8/R3K2R w KQ - 1 8');
  assert.deepEqual(question(castles,'O-O or 0-0-0?').moves,['e1g1','e1c1']);
  const promo=new Chess('4k3/1P6/8/8/8/8/7p/4K3 w - - 0 1');
  assert.deepEqual(question(promo,'b8=Q+ vs b8=N').moves,['b7b8q','b7b8n']);
  assert.equal(question(promo,'b8 or b8=N').type,'clarify');
  const black=new Chess();black.move('e4');
  assert.deepEqual(question(black,'Should I play e5 or c5?').moves,['e7e5','c7c5']);
});
test('multi-turn replies, pawn chases and alternatives always refer to the chosen side and position',()=>{
  const g=opening();
  const ask=q=>question(g,q,ctx);
  for(const q of ['Why the second?','Why that move?','What does it do?','Why the latter?','Can you explain why?','How come?'])assert.equal(ask(q).pick,1,q);
  for(const q of ['What about the former?','Why the first?','Why the other one?','Why Bc4?'])assert.equal(ask(q).pick,0,q);
  for(const q of ['Explain that more simply','Can you say that in other words?','I don’t get it','Simpler'])assert.equal(ask(q).detail,'simple',q);
  for(const q of ['How could they punish it?','What is their best reply?','Their reply?'])assert.equal(ask(q).detail,'counter',q);
  for(const q of ['Can they play a6?','How does that change if he goes after my bishop?','What if he plays a6?','What if Black answers with a6?']){
    assert.deepEqual(ask(q),{type:'line',moves:['f1b5','a7a6']},q);
  }
  assert.deepEqual(ask('Compare that with Bc4').moves,['f1b5','f1c4']);
  assert.match(ask('What if they take it?').text,/cannot legally capture/);
  assert.equal(ask('What if they play a3?').type,'clarify');
  assert.equal(question(g,'Why the second?').type,'clarify');
  assert.equal(ask('Who defends e4?').focus,'square');
  const capture=new Chess();for(const m of ['e4','d5'])capture.move(m);
  assert.deepEqual(question(capture,'What if they take it?',{moves:['e4d5'],pick:0}).moves,['e4d5','d8d5']);
});
test('memory is bounded by position, participant and retention period, ignores damaged entries and forgets on request',()=>{
  const s=store(),g=opening(),m=dialogueMemory('alpha',s);
  m.keep(g,pair,1,{question:'never store this'});
  assert.equal(JSON.parse(s.getItem('gm84:alpha:dialogue142'))[0].question,undefined);
  assert.equal(dialogueMemory('alpha',s).read(g).pick,1);
  assert.equal(dialogueMemory('alpha',s).read(new Chess()),null);
  assert.equal(dialogueMemory('beta',s).read(g),null);
  const old=JSON.parse(s.getItem('gm84:alpha:dialogue142'));
  old[0].at-=31*86400000;
  s.setItem('gm84:alpha:dialogue142',JSON.stringify(old));
  assert.equal(dialogueMemory('alpha',s).read(g),null);
  old[0].at=Date.now();old[0].moves=['e2e4'];
  s.setItem('gm84:alpha:dialogue142',JSON.stringify(old));
  assert.equal(dialogueMemory('alpha',s).read(g),null);
  const guest=dialogueMemory('guest',s);guest.keep(g,pair);
  assert.equal(dialogueMemory('guest',s).read(g),null);
  for(let n=1;n<=16;n++)m.keep(new Chess(g.fen().replace(/\d+$/,''+n)),pair);
  assert.equal(JSON.parse(s.getItem('gm84:alpha:dialogue142')).length,12);
  m.forget();assert.equal(m.read(g),null);assert.equal(s.getItem('gm84:alpha:dialogue142'),undefined);
});
test('browser model cannot trigger a download or introduce unverified moves and is destroyed on completion',async()=>{
  const g=opening(),ctrl=new AbortController();let created=0,destroyed=0,state='downloadable',output='';
  const model={availability:async()=>state,create:async()=>{created++;return {prompt:async()=>output,destroy:()=>destroyed++}}};
  const ask=()=>localInterpret(g,'Which path should I take?',ctx,ctrl.signal,model);
  for(const s of ['downloadable','downloading','unavailable']){state=s;assert.equal(await ask(),null)}
  assert.equal(created,0);
  state='available';output='f1c4 f1b5';assert.deepEqual((await ask()).moves,pair);
  output='a2a6';assert.equal(await ask(),null);
  output='second';assert.equal((await ask()).pick,1);
  output='safety';assert.equal((await ask()).focus,'safety');
  output='<markup>e4</markup>';assert.equal(await ask(),null);
  output='constructor';assert.equal(await ask(),null);
  assert.equal(created,destroyed);
  ctrl.abort();assert.equal(await ask(),null);
});
test('comparison text explains concrete targets, honest score gaps and forced mates from either perspective',()=>{
  const g=opening(),a={score:25,mate:null,pv:['f1c4','g8f6']},b={score:33,mate:null,pv:['f1b5','a7a6']};
  const close=contrast(g.fen(),[a,b]);
  assert.match(close.text,/are close/);assert.match(close.text,/f7/);assert.match(close.text,/knight on c6.*defend e5/);
  assert.deepEqual(close.marks,['c4','f7','b5','c6']);
  assert.match(contrast(g.fen(),[a,b],{pick:1,detail:'simple'}).text,/Move the bishop from f1 to b5/);
  assert.match(contrast(g.fen(),[a,b],{pick:1,detail:'counter'}).text,/Black can answer Bb5 with a6/);
  const black=new Chess();black.move('e4');
  const best={score:15,mate:null,pv:['c7c5']},other={score:-185,mate:null,pv:['a7a6']};
  assert.match(contrast(black.fen(),[best,other]).text,/For Black, Crownforge favors c5 by about 2.00 pawns/);
  assert.match(contrast(black.fen(),[best,{...other,mate:-3}]).text,/White has mate in 3/);
  const mate=new Chess();for(const m of ['f3','e5','g4'])mate.move(m);
  assert.match(idea(mate.fen(),'d8h4').short,/checkmate/);
});

test('real Crownforge dialogue, branch navigation, saving, reopening and aborting during play',async()=>{
globalThis.Worker=class {
  constructor(path){
    this.proc=spawn(process.execPath,["tests/uci-stdin.mjs"],{stdio:["pipe","pipe","inherit"]});
    this.proc.stdin.on("error",()=>{});
    createInterface({input:this.proc.stdout}).on("line",data=>this.onmessage?.({data}));
  }
  postMessage(s){this.proc.stdin.write(s+"\n");}
  terminate(){this.proc.kill();}
};
class E {
  constructor(t){this.tag=t;this.children=[];this.attrs={};this.css=new Set();this.classList={toggle:(key,on)=>on?this.css.add(key):this.css.delete(key)};this.txt="";this.isConnected=true}
  get textContent(){return this.txt+" "+this.children.map(c=>c.textContent).join(" ")}
  set textContent(v){this.txt=v;this.replaceChildren()}
  get firstElementChild(){return this.children[0]}
  setAttribute(k,v){this.attrs[k]=v}
  remove(){this.isConnected=false;this.parent.children=this.parent.children.filter(c=>c!==this)}
  append(...kids){this.children.push(...kids);for(const child of kids)child.parent=this}
  replaceChildren(...kids){this.children=[];this.append(...kids)}
  filter(f){return [...(f(this)?[this]:[]),...this.children.flatMap(c=>c.filter(f))]}
  pick(f){const a=this.filter(f);if(!a.length)throw Error("Not found "+f);return a.at(-1)}
}
globalThis.document={createElement:t=>new E(t),createElementNS:(ns,t)=>new E(t)};
globalThis.window=new EventTarget();
window.speechSynthesis={getVoices:()=>[{lang:"en-us",localService:true}],speak:u=>{window.voice=u.text},cancel(){}};
window.SpeechSynthesisUtterance=globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
const host=new E("main");
const ask=async q=>{const c=host.pick(e=>e.tag==="input");c.value=q; c.parent.onsubmit({preventDefault(){}});await wait()};
const wait=async()=>{for(let i=0;i<3000&&host.textContent.includes("Checking this position");i++)await new Promise(r=>setTimeout(r,20))};
const btn=label=>host.pick(e=>e.tag==="button"&&e.txt===label);
const press=async label=>{btn(label).onclick();await wait()};
  globalThis.academyLocalProfile='learner';
  globalThis.localStorage=store();
  const last=()=>host.pick(e=>e.className==='c14-answer');
  const labels=()=>last().filter(e=>e.className==='c14-line').map(e=>e.children[0].txt);
  let saved;
  const options={fen:opening().fen(),onStudy:entry=>saved=entry};
  let stop=mountCoach(host,options);
  await ask('Compare Bc4 with Bb5');
  assert.equal(labels().length,2);
  assert.match(labels()[0],/^1 · Bc4/);assert.match(labels()[1],/^2 · Bb5/);
  assert.match(last().textContent,/f7/);assert.match(last().textContent,/knight on c6/);
  await press('Why the second?');assert.equal(labels().length,1);assert.match(last().textContent,/Bb5 · Your bishop/);
  await ask('Explain that more simply');assert.match(last().textContent,/Move the bishop from f1 to b5/);
  await press('Their reply?');assert.match(last().textContent,/Black can answer Bb5/);
  await ask('What if they play a6?');assert.match(last().textContent,/After Bb5 a6, White can play/);
  await press('Save to Study');assert.deepEqual(saved.line.slice(0,2),['Bb5','a6']);
  await press('Next ›');await press('Next ›');
  assert.match(host.textContent,/White to move.*2 \//);
  await press('Start');
  await ask('What about the other one?');assert.match(last().textContent,/Bc4 · Your bishop/);
  stop();
  stop=mountCoach(host,options);assert.match(last().textContent,/Last time.*Bc4 and Bb5/);
  await press('Clear coach memory');assert.match(last().textContent,/Cleared/);
  stop();
  stop=mountCoach(host,options);assert.doesNotMatch(host.textContent,/Last time/);
  const pending=ask('Compare Bc4 with Bb5');
  window.dispatchEvent(new Event('liveStart'));await pending;
  assert.equal(host.children.length,0);assert.match(host.textContent,/paused/);
  stop();
});
