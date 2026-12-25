// Cached voice imports must stay inert. Exercise the replacement through the
// same public setupContact entry point used by the live board.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {setupVoice} from "../voice96.js";

const source = readFileSync(new URL("../contact.js", import.meta.url), "utf8");
const legacy = readFileSync(new URL("../voice96.js", import.meta.url), "utf8");
assert.doesNotMatch(source + legacy, /getUserMedia|RTCPeerConnection|academy_voice/);
assert.doesNotMatch(source, /voice96|setupVoice/);
const retired = setupVoice(() => assert.fail("unexpected media request"));
retired({id:"legacy",side:"b"});
retired(null);

const noop = ()=>{};
function element(tag) {
  return {
    tag, style:{}, setAttribute(key,value){this[key]=value}, before(child){this.previousElementSibling=child}, hidden:false, children:[], classList:{toggle:noop,add:noop,remove:noop},
    addEventListener:noop, focus:noop, querySelectorAll:()=>[],
    querySelector(name){return this.children.find(c=>c.tag===name)},
    append(child){child.remove();child.parent=this;this.children.push(child)},
    replaceChildren(){this.children=[]},
    remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this)}
  };
}
const nodes = {};
const get = id => nodes[id] ??= element("div");
get("chatCompose").append(element("button"));
get("chatBox").hidden = true;
const document = {getElementById:get,createElement:element,addEventListener:noop};
const next = ()=>new Promise(resolve=>setImmediate(resolve));
let member = false;
const calls=[], privacy=[];
const item = {mine:false,body:"Hi",nonce:"opponent",sent:"2026-12-25T08:01:00Z"};
let data = {state:"off",items:[]};
async function request(op, body) {
  calls.push({op,...body});
  if(op==="social")return {ok:true};
  if(body.task==="chat_ask")data={state:"pending"};
  if(body.task==="chat_accept")data={state:"open",items:[item]};
  if(body.task==="chat_report")data={state:"closed",id:"ticket"};
  return data;
}
const rpc = async (method, args) => {
  assert.equal(method,"academy_chat113");
  assert.equal(args.op,"mute");
  privacy.push(args.payload);
  return {muted:args.payload.muted};
};
const setup = new Function("signedIn","rpc","window","document","navigator","setTimeout","clearTimeout","confirm","onDashboard",
  source.replace(/^import .*;$/gm,"").replace("export function setupContact","function setupContact")+"\nreturn setupContact;"
)(()=>member,rpc,{addEventListener:noop},document,{onLine:true},noop,noop,()=>true,noop);
const match = setup(request);
const quick = nodes.chatCompose.previousElementSibling;
assert.equal(quick.hidden,true);
assert.equal(quick.role,"group");
const game = {id:"first",side:"w",black:"BlackPlayer",white:"WhitePlayer",rated:true};
const action = async label=>{
  const control=nodes.chatActions.children.find(b=>b.textContent===label);
  assert(control,"Missing "+label);
  control.onclick();
  await next();
};
match(game);
member=true;
match({...game,side:null});
match({...game,waiting:true});
match({...game,result:"cancelled"});
assert.equal(nodes.chatBox.hidden,true);
assert.equal(calls.length,0);
match(game);
await next();
assert.match(nodes.chatInfo.textContent,/13 or older/);
await action("Request chat");
assert.equal(calls.at(-1).task,"chat_ask");
assert.equal(calls.at(-1).topic,"age13_265");
assert.equal(nodes.chatCompose.hidden,true);
data={state:"invited"};
const second={...game,id:"second",side:"b",rated:false};
match(second);
await next();
assert.match(nodes.chatInfo.textContent,/13 or older/);
await action("Accept chat");
assert.equal(calls.at(-1).task,"chat_accept");
assert.equal(calls.at(-1).topic,"age13_265");
assert.equal(nodes.chatCompose.hidden,false);
assert.equal(quick.hidden,false);
const buttons=quick.children[0].children;
assert.deepEqual(buttons.map(b=>b.textContent),["👍","👏","🤝","Good game"]);
nodes.chatText.value="Good luck";
buttons[3].onclick();
await next();
assert.equal(calls.at(-1).body,"Good game");
assert.equal(calls.at(-1).topic,"age13_265");
assert.equal(nodes.chatText.value,"Good luck");
nodes.chatCompose.onsubmit({preventDefault:noop});
await next();
assert.equal(calls.at(-1).task,"chat_send");
assert.equal(calls.at(-1).topic,"age13_265");
await action("Mute");
assert.equal(quick.hidden,true);
assert.equal(nodes.chatCompose.hidden,true);
assert.equal(nodes.chatLog.children.length,0);
await action("Unmute");
assert.deepEqual(privacy,[{handle:"WhitePlayer",muted:true},{handle:"WhitePlayer",muted:false}]);
assert.equal(nodes.chatCompose.hidden,false);
match({...second,result:"1-0"});
assert.equal(quick.hidden,true);
assert.equal(nodes.chatCompose.hidden,true);
await next();
const count=calls.length;
nodes.chatText.value="after game";
nodes.chatCompose.onsubmit({preventDefault:noop});
assert.equal(calls.length,count);
nodes.chatLog.children[0].querySelector("button").onclick();
await next();
assert.equal(calls.at(-1).task,"chat_report");
assert.equal(calls.at(-1).nonce,"opponent");
assert.match(nodes.chatInfo.textContent,/reported/);
data={state:"open",items:[item]};
match(game);
await next();
await action("Block player");
assert.deepEqual(calls.at(-1),{op:"social",task:"block",name:"BlackPlayer"});
assert.equal(nodes.chatLog.children.length,0);
assert.equal(nodes.chatCompose.hidden,true);
match(null);
assert.equal(nodes.chatBox.hidden,true);
console.log("PASS voice retired, signed 13+ consent, text, mute, unmute, end, report and block");
