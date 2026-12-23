import assert from 'node:assert/strict';
import {mountStudio,studyMatches} from './studio140.js';
const storage=new Map();
globalThis.window=globalThis;
globalThis.confirm=()=>true;
globalThis.localStorage={setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k)};
class El{
  dataset={}; attrs={}; children=[]; style={setProperty:(k,v)=>this.style[k]=v}; classList={add:c=>this.className+=' '+c};
  constructor(tag,t=''){this.tag=tag;this.textContent=t}
  append(...nodes){for(const n of nodes){this.children.push(n);n.parent=this}}
  add(opt){this.append(opt)}
  get options(){return this.children}
  remove(){this.parent.children=this.parent.children.filter(k=>k!==this)}
  replaceChildren(...kids){this.children=[];this.append(...kids)}
  setAttribute(k,v){this.attrs[k]=v}
  get all(){return [this,...this.children.flatMap(n=>n.all)]}
  querySelectorAll(s){return this.all.filter(n=>s[0]==='.'?n.className?.split(' ').includes(s.slice(1)):s[0]==='['?s.slice(1,-1) in n.attrs:n.tag===s)}
  querySelector(s){return this.querySelectorAll(s)[0]}
}
globalThis.Option=class extends El{constructor(t,v){super('option',t);this.value=v}};
globalThis.document={createElement:tag=>new El(tag),createElementNS:(_,tag)=>new El(tag)};
let doc={title:'Repertoire',chapters:[]}, host=new El('div'),saved,ask,pos;
const mount=(readonly=false,book=doc,options={})=>mountStudio(host,book,{readonly,change:d=>saved=structuredClone(d),position:p=>pos=p,ask:p=>ask=p,practiceKey:'test',...options});
const find=test=>{const n=host.all.find(test);if(!n)throw Error('No '+String(test));return n};
const press=label=>{try{find(n=>n.tag==='button'&&n.textContent===label).onclick()}catch(e){console.log(label);throw e}};
const move=(...names)=>names.forEach(s=>find(n=>n.dataset.stSquare===s).onclick());
const input=(index,v)=>{const t=host.querySelectorAll('textarea')[index];t.value=v;t.oninput?.()};
let a=mount();
assert.equal(host.querySelectorAll('.sq').length,64);
move('e2','e4','e7','e5');
assert.deepEqual(pos.history,['e4','e5']);
press('← Back');move('c7','c5');input(0,'Sicilian');press('Arrow');move('c5','d4');press('Circle');move('d4');
assert.deepEqual(saved.chapters[0].root.kids[0].kids[1].marks,['Gc5d4','Gd4']);
assert.equal(saved.chapters[0].root.kids[0].kids[1].note,'Sicilian');
press('Make main line');press('Ask coach');
assert.deepEqual(ask.history,['e4','c5']);
assert.equal(saved.chapters[0].root.kids[0].kids[0].san,'c5');
press('← Back');input(1,'Choose a defense');
press('Try this position');
assert.ok(pos.practicing&&!host.all.some(n=>n.textContent==='Ask coach'));
move('d7','d5');assert.match(host.querySelector('.st-message').textContent,/outside/);
move('c7','c5');
assert.ok(host.all.some(n=>n.tag==='p'&&n.textContent==='Sicilian'));
press('Finish');
assert.deepEqual(pos.history,['e4']);
assert.equal(Object.values(JSON.parse(storage.get('studio140-recall:test')))[0].streak,0);
press('+ Chapter');assert.equal(saved.chapters.length,2);
input(2,'4k3/8/8/8/8/8/p7/4K3 b - - 0 31');press('Add to study');
move('a2','a1');press('Promote to knight');assert.equal(pos.san,'a1=N');
a.destroy();a=mount(true);
move('d2','d4');assert.deepEqual(pos.history,[]);assert.ok(!host.all.some(k=>k.textContent==='+ Chapter'));
move('e2','e4','e7','e5');assert.deepEqual(pos.history,['e4','e5']);
a.destroy();storage.clear();a=mount(true,doc,{promptOnly:true,practice:true});
assert.ok(pos.practicing);assert.deepEqual(pos.history,['e4']);press('Show answer');press('Finish');assert.ok(!pos.practicing);
console.log('Studio mock DOM tests passed');

a.destroy();
// On an existing study follow only saved SAN paths, including sidelines and
// custom starting positions. A stale path leaves the current board intact.
const linked={index:0,history:['e4','e5']};
a=mount(true,doc,{initialPath:linked});
assert.deepEqual(a.position().history,linked.history);
assert.equal(a.follow(0,['e4','c5']),true);
assert.deepEqual(pos.history,['e4','c5']);
assert.equal(a.follow(2,['a1=N']),true);
assert.equal(pos.index,2);
const before=a.position();
for(const [index,moves] of [[-1,[]],[3,[]],['0',[]],[0,null],[0,['e4','e6']],[0,['e2e4']],[0,['--']],[0,['e4',null]]]){
  assert.equal(a.follow(index,moves),false);
  assert.deepEqual(a.position(),before);
}
assert.equal(a.follow(1,[]),true);
assert.equal(pos.index,1);
a.destroy();
assert.equal(a.follow(0,[]),false);
a=mount(true,doc,{initialPath:{index:4,history:['c4']}});
assert.equal(pos.index,0);assert.deepEqual(pos.history,[]);
a.destroy();

const {chapter}=await import('./studio-tree140.js');
const one=chapter('Find both moves',undefined,['e4','c5','Nf3']);
one.root.question='First?';
one.root.kids[0].kids[0].question='After c5?';
const two=chapter('Finish',undefined,['d4']);
two.root.question='Last?';
const set={title:'Guided puzzle',chapters:[one,two]};
const answers=[];
const onAnswer=event=>{
  assert.equal(pos.fen,event.fen);
  assert.equal(pos.index,event.chapterIndex);
  answers.push(event);
  return 'Progress recorded.';
};
const previous=JSON.stringify([...storage]);
a=mount(true,set,{quizOnly:true,onAnswer,initialPath:{index:1,history:[]}});
assert.equal(pos.index,0);assert.ok(pos.practicing);
assert.equal(a.follow(1,[]),false);
assert.ok(host.all.some(n=>n.textContent==='Practice · 1 of 3'));
const firstFen=pos.fen;
move('d2','d4');
assert.equal(answers.length,0);
move('e2','e4');
assert.deepEqual(answers,[{chapterIndex:0,success:false,fen:firstFen,san:'e4'}]);
assert.match(host.querySelector('.st-message').textContent,/Progress recorded/);
const advance=find(n=>n.textContent==='Next position').onclick;
advance();advance(); // stale clicks must not skip a question
assert.deepEqual(pos.history,['e4','c5']);
const secondFen=pos.fen;
press('Show answer');
assert.deepEqual(answers[1],{chapterIndex:0,success:false,fen:secondFen,san:'Nf3'});
press('Next position');
assert.equal(pos.index,1);
move('d2','d4');
assert.deepEqual(answers[2],{chapterIndex:1,success:true,fen:firstFen,san:'d4'});
press('Finish');
assert.ok(!pos.practicing);
assert.equal(JSON.stringify([...storage]),previous);
assert.ok(!host.all.some(n=>n.textContent==='Repertoire practice'));
press('Practice');press('Show answer');press('End practice');
assert.equal(answers.length,3);
a.destroy();
// Ending early, inspecting answers and later replaying must not complete
// the original credited run.
a=mount(true,set,{practice:true,quizOnly:true,onAnswer});
move('e2','e4');press('End practice');
assert.equal(a.follow(0,['e4','c5','Nf3']),true);
a.practice();
assert.deepEqual(pos.history,[]);
move('e2','e4');press('Next position');move('g1','f3');
assert.equal(answers.length,4);
a.destroy();
console.log('Studio follow, linked positions and guided quizzes passed');

a.destroy();
const searchBook={title:'Search and restore',chapters:[chapter('Italian',undefined,['e4','e5','Nf3']),chapter('Queen pawn',undefined,['d4','d5'])]};
searchBook.chapters[0].root.kids[0].kids[0].note='Develop knights';
searchBook.chapters[1].root.question='Control center';
assert.deepEqual(studyMatches(searchBook.chapters,'develop knights')[0].history,['e4','e5']);
assert.deepEqual(studyMatches(searchBook.chapters,'queen pawn')[0].history,[]);
assert.equal(studyMatches(searchBook.chapters,'x').length,0);
a=mount(false,searchBook);
let search=find(n=>n.attrs['aria-label']==='Find in study');
search.value='Develop knights';search.oninput();press('Italian · e5');
assert.deepEqual(pos.history,['e4','e5']);
press('Cut line');
assert.deepEqual(pos.history,['e4']);assert.equal(searchBook.chapters[0].root.kids[0].kids.length,0);
press('Undo last deletion');assert.deepEqual(pos.history,['e4','e5']);
assert.equal(searchBook.chapters[0].root.kids[0].kids[0].note,'Develop knights');
press('Remove chapter');assert.equal(searchBook.chapters.length,1);
press('Undo last deletion');assert.equal(searchBook.chapters.length,2);
a.destroy();a=mount(true,searchBook);assert.ok(!host.all.some(n=>n.textContent==='Undo last deletion'));
search=find(n=>n.attrs['aria-label']==='Find in study');search.value='Control center';search.oninput();
press('Queen pawn · Start');assert.equal(pos.index,1);assert.deepEqual(pos.history,[]);
a.destroy();
console.log('Study search and session deletion recovery passed');
