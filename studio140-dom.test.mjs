import assert from 'node:assert/strict';
import {mountStudio} from './studio140.js';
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
