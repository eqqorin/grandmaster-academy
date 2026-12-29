import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({load(url,ctx,next){
 if (url.endsWith('/reti-practice.js')) return {format:'module',shortCircuit:true,source:readFileSync(new URL(url),'utf8').replace(/^import .*account.js.*$/m,"const currentAccess=()=> 'session';").replace(/^import .*gallery.js.*$/m,"const rpc=async()=>({role:globalThis.role});")};
 return next(url,ctx);
}});
const {openReti}=await import('../reti-practice.js');
const els={}, panel={isConnected:true};
let game,worker;
globalThis.window={ground233:(b,g)=>game=g};
globalThis.Worker=class {constructor(){worker=this} postMessage(){} terminate(){this.dead=true}};
class Element {
 children=[]; dataset={}; classList={toggle(){}};
 setAttribute(){} append(e){this.children.push(e)} replaceChildren(){this.children=[]}
 querySelector(s){return els[s]??=new Element}
 querySelectorAll(){return [els.side={value:'w'},els.stage={value:'0'}]}
 showModal(){this.open=true} close(){this.open=false} remove(){this.removed=true}
}
globalThis.document={createElement:()=>new Element,body:new Element};
const controller=new AbortController();
await assert.rejects(openReti(panel,controller.signal));
assert.equal(document.body.children.length,0);
globalThis.role='admin';
await openReti(panel,controller.signal);
const click=s=>els['#retiBoard'].children.find(e=>e.dataset.square===s).onclick();
await els['[data-hint]'].onclick();
assert.match(els['[data-idea]'].textContent,/Nf3/);
click('g1');click('f3');
await new Promise(r=>setTimeout(r,450));
assert.deepEqual(game.history(),['Nf3','d5']);
els['[data-undo]'].onclick();
assert.equal(game.history().length,0);
els.side.value='b';els.side.onchange();
assert.equal(game.turn(),'b');
assert.equal(els['#retiBoard'].children[0].dataset.square,'h1');
click('e7');click('e5');
await new Promise(r=>setTimeout(r,450));
assert.ok(worker);
const before=game;
controller.abort();
assert.ok(worker.dead);
worker.onmessage({data:'f3e5'});
assert.equal(before.history().length,2);
assert.ok(document.body.children[0].removed);
console.log('Mock dashboard: denied role, hint, reply, undo, Black orientation and stale worker passed.');
