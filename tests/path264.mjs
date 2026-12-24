import assert from 'node:assert/strict';
import {Chess} from '../assets/chess.mjs';
import {mountPath,studyRating264,saveStudy264,probes264,suggestion264} from '../path264.mjs';

assert.equal(probes264.length,3);
for(const [i,p] of probes264.entries()){
  const game=new Chess(p.fen);
  assert.equal(game.isGameOver(),false);
  for(const [j,san] of p.moves.entries()){
    const move=game.move(san,{strict:true});
    assert.equal(move.san,san);
    if(i===0)assert.equal(move.captured==='q',j===p.answer);
    if(i===1)assert.equal(game.moves().every(s=>!s.endsWith('#')),j===p.answer);
    if(i===2)assert.equal(game.isStalemate(),j!==p.answer);
    game.undo();
  }
}
assert.equal(suggestion264([0,1,1]),1600);
assert.equal(suggestion264([0,0,1]),1200);
assert.equal(suggestion264([0,0,0]),800);
assert.equal(suggestion264([1,0,0]),400);
for(const missing of [[],[0,1],new Array(3),[0,1,4],null])assert.equal(suggestion264(missing),0);

const store=new Map(),events=[],destinations=[];
globalThis.localStorage={getItem:key=>store.get(key)??null,setItem:(k,v)=>store.set(k,v)};
globalThis.window={academyLocalProfile:'student-A',academyHome84:{history:[],rating:735},dispatchEvent:e=>events.push(e.type),page:id=>destinations.push(id)};
const automatic=()=>studyRating264(window.academyHome84.rating);
assert.equal(automatic(),735);
assert.equal(saveStudy264('student-A',1200),'saved');
assert.equal(automatic(),1200);
assert.equal(window.academyHome84.rating,735);
window.academyLocalProfile='student-B';
assert.equal(automatic(),735);
assert.equal(saveStudy264('student-A',400),'blocked');
assert.equal(saveStudy264('student-B',9999),'blocked');
window.inMatch=true;
assert.equal(saveStudy264('student-B',400),'blocked');
window.inMatch=false;

class Element {
  constructor(tag){this.tag=tag;this.children=[];this.style={};this.isConnected=true}
  get selectedOptions(){return this.children.filter(c=>c.value===this.value)}
  get firstElementChild(){return this.children[0]}
  append(child){this.children.push(child)}
  replaceChildren(){this.children=[]}
  setAttribute(key,value){this[key]=value}
  focus(){}
  click(){if(!this.disabled)this.onclick?.()}
  all(){return [this,...this.children.flatMap(c=>c.all())]}
}
let started=0;
globalThis.document={createElement:tag=>new Element(tag),getElementById:id=>id==='start84'?{isConnected:true,click:()=>started++}:null};
const root=new Element('div');
const button=label=>root.all().find(e=>e.tag==='button'&&e.textContent===label);
mountPath(root);
assert.equal(root.firstElementChild.open,true);
mountPath(root);
assert.equal(root.children.length,1);
assert.equal(root.firstElementChild.open,false);
root.firstElementChild.open=true;
button('Try 3 questions').click();
for(const [i,p] of probes264.entries()){
  button(p.choices[p.answer]).click();
  if(i<2)button('Next question').click();
}
assert.equal(automatic(),735,'answering alone must never apply a suggestion');
button('Use Calculation').click();
assert.equal(automatic(),1600);
const select=root.all().find(e=>e.tag==='select');
select.value='0';select.onchange();
assert.equal(automatic(),735);
assert.deepEqual(events,['studyLevel264','studyLevel264']);
button('Review my game').click();
button('Learn the basics').click();
button('Practice a weakness').click();
assert.deepEqual(destinations,['importGame','paths']);
assert.equal(started,1);
const again=new Element('div');
mountPath(again);
assert.equal(again.firstElementChild.open,false);
window.academyLocalProfile='student-A';
assert.equal(automatic(),1200);
button('Review my game').click();
assert.equal(destinations.length,2);
assert.ok([...store.keys()].every(k=>k.endsWith(':path264')));
localStorage.setItem=()=>{throw Error('Storage unavailable')};
assert.equal(saveStudy264('student-A',800),'temporary');
assert.equal(automatic(),800);
window.academyLocalProfile='guest';
assert.equal(saveStudy264('guest',800),'blocked');
assert.equal(automatic(),735);
console.log('Practice placement, account separation, navigation and automatic reset passed.');
