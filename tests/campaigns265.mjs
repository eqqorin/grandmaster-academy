// No browser, SMTP account, or network access required.
import assert from 'node:assert/strict';
import {campaignCopy,campaignState265,mountCampaigns} from '../campaigns265.mjs';
const expected={welcome:'/?learning=coach',game:'/game-review/',due:'/?learning=due',weekly:'/?learning=weekly',parent:'/?learning=family'};
for(const [kind,path] of Object.entries(expected)){
  const copy=campaignCopy(kind);
  assert.equal(copy.path,path);
  assert.ok(copy.subject.length>8&&copy.body.length>20);
  assert.doesNotMatch(copy.subject+copy.body,/[@{}<>\r\n]/);
  copy.path='changed';
  assert.equal(campaignCopy(kind).path,path);
}
for (const kind of ['unknown','__proto__','toString',undefined])assert.throws(()=>campaignCopy(kind));
const initial={eligible:true,parent:false,topics:[],zone:'America/Los_Angeles',blocked:false,delivery:false};
assert.equal(campaignState265(initial).live,false);
assert.equal(campaignState265({...initial,delivery:true}).live,true);
assert.equal(campaignState265({...initial,blocked:true,delivery:true}).canEdit,false);
assert.equal(campaignState265({...initial,eligible:false}).canEdit,false);
assert.deepEqual(campaignState265({...initial,topics:['weekly','parent']}).saved,['weekly']);
assert.throws(()=>campaignState265({...initial,zone:'America/Unknown'}));
assert.throws(()=>campaignState265({...initial,topics:['unauthorized']}));
assert.throws(()=>campaignState265({...initial,eligible:'yes'}));

class Element extends EventTarget {
  constructor(tag,doc){super();Object.assign(this,{tag,ownerDocument:doc,children:[],isConnected:true,textContent:'',open:false})}
  append(n){n.parent=this;this.children.push(n)}
  replaceChildren(){this.children=[]}
  remove(){this.isConnected=false;this.parent.children=this.parent.children.filter(n=>n!==this)}
  setAttribute(name,s){this[name]=s}
  removeAttribute(name){delete this[name]}
  all(){return [this,...this.children.flatMap(c=>c.all())]}
  querySelector(selector){return this.all().find(e=>e.className===selector.slice(1))}
  click(){if(!this.disabled)this.onclick?.()}
  toggle(open=true){this.open=open;this.ontoggle()}
}
const doc=new EventTarget();
doc.defaultView=Object.assign(new EventTarget(),{Event,academyLocalProfile:'fixture'});
doc.createElement=tag=>new Element(tag,doc);
const root=doc.createElement('div');
const text=()=>root.all().map(n=>n.textContent).join(' ');
const inputs=()=>root.all().filter(x=>x.tag==='input');
const buttons=label=>root.all().find(n=>n.tag==='button'&&n.textContent===label);
const wait=()=>new Promise(resolve=>setImmediate(resolve));
let data=initial;
const calls=[];
const clean=mountCampaigns(root,{
  current:()=>true,
  rpc:async(op,args)=>{
    calls.push([op,args]);
    if(op==='save')data={...data,...args};
    if(op==='off')data={...data,topics:[]};
    if(op==='request'||op==='cancel')data={...data,pending:op==='request'};
    return data;
  }
});
const details=root.children[0];
assert.equal(details.open,false);
assert.equal(calls.length,0);
details.toggle();await wait();
assert.match(text(),/Delivery is paused/);
assert.match(text(),/From GM Academy · Study emails/);
assert.equal(inputs().length,3);
assert.equal(inputs().some(n=>n.checked),false);
assert.ok(buttons('Save email preferences').disabled);
assert.equal(text().includes(campaignCopy('parent').subject),false);
const due=inputs().find(n=>n.value==='due');
due.checked=true;due.onchange();
assert.equal(calls.length,1);
buttons('Save email preferences').click();await wait();
assert.deepEqual(calls[1],['save',{topics:['due'],zone:initial.zone}]);
assert.match(text(),/Preferences saved. Delivery is paused/);
buttons('Turn off all study emails').click();await wait();
assert.deepEqual(calls[2],['off',{}]);
assert.equal(inputs().some(n=>n.checked),false);
details.toggle(false);
data={...initial,parent:true};
details.toggle();await wait();
assert.equal(inputs().length,4);
assert.ok(text().includes(campaignCopy('parent').subject));
details.toggle(false);
data={...initial,blocked:true,topics:['weekly']};
details.toggle();await wait();
assert.equal(inputs().length,0);
assert.ok(buttons('Turn off all study emails'));
assert.match(text(),/delivery is blocked/);
details.toggle(false);
data={...initial,eligible:false};
details.toggle();await wait();
assert.equal(inputs().length,0);
assert.match(text(),/18 or older/);
assert.match(text(),/Never send identity documents/);
buttons('Request adult eligibility review').click();await wait();
assert.deepEqual(calls.at(-1),['request',{}]);
assert.match(text(),/review pending/);
assert.equal(inputs().length,0);
buttons('Cancel request').click();await wait();
assert.deepEqual(calls.at(-1),['cancel',{}]);
assert.ok(buttons('Request adult eligibility review'));
assert.equal(inputs().length,0);
clean();
assert.equal(root.children.length,0);
let release;
const dispose=mountCampaigns(root,{current:()=>true,rpc:()=>new Promise(resolve=>{release=resolve})});
root.children[0].toggle();
doc.defaultView.dispatchEvent(new Event('identityChanged'));
release(initial);
await wait();
assert.equal(root.children.length,0);
dispose();
console.log('Email copy, opt-in, paused delivery, saved states, unsubscribe and identity checks passed.');
