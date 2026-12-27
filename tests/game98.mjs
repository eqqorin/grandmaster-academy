// Offline client regression tests. Run with node --test tests/game98.mjs.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {analysisTree} from "../score-lines.js";
import {Chess} from "../assets/chess.mjs";
import {formatClock,pool} from "../clocks.js";
import {clockFilter,measurements} from "../speed196.js";
import {createMatchConnection} from "../connection146.js";
import {createReadDeadline} from "../read-deadline178.js";

const source=name=>readFileSync(new URL("../"+name+".js",import.meta.url),"utf8");
const mate=source("mate");
const client=source("online").replace(/^import .*;\s*$/gm,"").replace(/^export /gm,"");
const noop=()=>{};
const mateLine=["f2f3","e7e5","g2g4","d8h4"];
const snapshot=(patch={})=>({
  id:"practice-test", version:1, side:"w",white:"A",black:"B",moves:[],waiting:false,
  seconds:300,inc:0,white_ms:300000,black_ms:300000,result:null,rated:false,delta:0,
  ...patch
});

// A small, detached DOM with just the operations that the match renderer uses.
class Element extends EventTarget {
  children=[];dataset={};attrs={};className="";value="";hidden=false;_text="";
  classList={
    toggle:(n,v)=>{if(v)this.classList.add(n);else this.classList.remove(n)},
    add:(...names)=>{this.className=[...new Set([...this.className.split(" "),...names])].join(" ").trim()},
    remove:(...names)=>{this.className=this.className.split(" ").filter(x=>!names.includes(x)).join(" ")},
    contains:n=>this.className.split(" ").includes(n)
  };
  get childElementCount(){return this.children.length}
  get previousElementSibling(){const a=this.parentElement.children;return a[a.indexOf(this)-1]}
  prepend(...kids){for(const c of kids.reverse()){c.remove();c.parentElement=this;this.children.unshift(c)}}
  before(c){c.remove();c.parentElement=this.parentElement;const a=c.parentElement.children;a.splice(a.indexOf(this),0,c)}
  after(c){c.remove();c.parentElement=this.parentElement;const a=c.parentElement.children;a.splice(a.indexOf(this)+1,0,c)}
  add(c){this.append(c)}
  focus(){}
  getBoundingClientRect(){return {top:0,bottom:0}}
  removeAttribute(k){delete this.attrs[k]}
  get textContent(){return this._text+this.children.map(c=>c.textContent??c).join("")}
  set textContent(s){this._text=s;this.children=[]}
  append(...kids){for(const c of kids){if(typeof c==="object")c.parentElement=this;this.children.push(c)}}
  replaceChildren(...kids){this.textContent="";this.append(...kids)}
  remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(c=>c!==this)}
  setAttribute(k,v){this.attrs[k]=String(v)}
  getAttribute(k){return this.attrs[k]??null}
  toggleAttribute(k,v){if(v)this.attrs[k]=true;else delete this.attrs[k]}
  closest(){return null}
  click(){return this.onclick?.({detail:0})}
  showModal(){this.open=true}
  close(){this.open=false}
  scrollIntoView(){}
  *walk(){for(const c of this.children)if(c instanceof Element){yield c;yield* c.walk()}}
  querySelectorAll(s){
    return [...this.walk()].filter(c=>s.split(",").some(q=>q==='[data-match-write]'?Object.hasOwn(c.dataset,'matchWrite'):q.startsWith(".")?c.classList.contains(q.slice(1)):
      q==='[data-ply="'+c.dataset.ply+'"]'||q==='[data-history]'&&'history' in c.dataset||
      q==='[aria-current]'&&c.attrs['aria-current']||q==='[aria-current="step"]'&&c.attrs['aria-current']==='step'?true:
      q.startsWith("#")?c.id===q.slice(1):q==='[data-square="'+c.dataset.square+'"]'));
  }
  querySelector(s){return this.querySelectorAll(s)[0]||null}
}
function fixture() {
  const window=new EventTarget(),document=new EventTarget(),body=new Element(),nodes=new Map();
  const get=id=>{
    if(id==="mateResult")return body.querySelector("#mateResult");
    if(!nodes.has(id))nodes.set(id,new Element());
    return nodes.get(id);
  };
  document.getElementById=get;
  document.createElement=()=>new Element();
  document.createComment=()=>new Element();
  const panel=new Element();
  get('match').append(panel);
  panel.append(new Element(),get('liveMoves'));
  document.body=body;
  let time=10000,buzzes=0,response;
  const timeouts=new Map(),requests=[],sockets=[];
  class Socket{
    readyState=1;
    sent=[];
    constructor(){sockets.push(this)}
    send(value){this.sent.push(JSON.parse(value))}
    close(){this.readyState=3;this.onclose?.()}
  }
  Object.assign(window,{academyFlag:()=>new Element(),academyPiece:()=>new Element(),buzz85:()=>buzzes++});
  const ctx=vm.createContext({
    analysisTree,Option:class extends Element{constructor(text,value){super();this.textContent=text;this.value=value}},
    window,document,Chess,formatClock,pool,clockFilter,monitor:()=>({...measurements(),moving:noop,next:noop}),Event,CustomEvent,AbortController,WebSocket:Socket,
    createMatchConnection:()=>createMatchConnection(()=>time),
    createReadDeadline:()=>createReadDeadline(()=>time,(fn,ms)=>{timeouts.set(fn,ms);return fn},fn=>timeouts.delete(fn)),performance:{now:()=>time},location:{hash:"",search:""},navigator:{onLine:false},
    project:"https://example.invalid",publishable:"",glyph:{},initRealms:()=>noop,signedIn:()=>true,
    sessionStorage:{setItem:noop,removeItem:noop},requestAnimationFrame:f=>f(),cancelAnimationFrame:noop,
    setInterval:noop,clearInterval:noop,setTimeout:(fn,ms)=>{timeouts.set(fn,ms);return fn},
    clearTimeout:fn=>timeouts.delete(fn),movePipe:()=>({close:noop,resume:noop}),liveInput:()=>noop,
    premoves:()=>({clear:noop,ready:()=>false,waiting:noop,source:noop,take:noop}),
    setupContact:()=>noop,setupClocks:()=>({disconnect:noop}),
    send:async(op,args)=>{requests.push([op,args]);if(response instanceof Error)throw response;return response}
  });
  vm.runInContext(mate,ctx);
  // Retain the actual run, showGame, board and tick functions. The two
  // transports, timers and UI dependencies never access external resources.
  vm.runInContext(client+'\nrequest=send; navigator.onLine=true; visible=true; globalThis.api={showGame,tick,run,sendMove,tap,board:()=>board,current:()=>game,preview:()=>preview};',ctx);
  return {...ctx.api,window,get,timeouts,requests,sockets,advance:ms=>time+=ms,buzzes:()=>buzzes,
    reply:data=>response=data};
}

test("checks, mates for both colors and four draw reasons",()=>{
  const outcome=fixture().window.academyOutcome;
  const check=new Chess("7k/8/7R/8/8/8/8/K7 b - - 0 1");
  assert.equal(check.isCheck(),true);
  assert.equal(outcome(check),null);
  for(const [moves,result] of [[mateLine,"0-1"],[["e4","e5","Qh5","Nc6","Bc4","Nf6","Qxf7#"],"1-0"]]){
    const game=new Chess();for(const move of moves)game.move(move);
    assert.equal(outcome(game).result,result);assert.equal(outcome(game).reason,"Checkmate");
  }
  for(const [fen,reason] of [
    ["7k/5K2/6Q1/8/8/8/8/8 b - - 0 1","Stalemate"],
    ["7k/8/8/8/8/8/8/K7 w - - 0 1","Insufficient material"],
    ["7k/8/8/8/8/8/3R4/K7 w - - 100 60","Fifty moves"]
  ]){
    const score=outcome(new Chess(fen));assert.equal(score.reason,reason);assert.equal(score.result,"1/2-1/2");
  }
  const g=new Chess();
  for(let i=0;i<2;i++)for(const m of ["Nf3","Nf6","Ng1","Ng8"])g.move(m);
  assert.equal(outcome(g).reason,"Threefold repetition");
});
test("server clocks follow the active side and warn once below 30 seconds",()=>{
  const f=fixture();
  f.showGame(snapshot({white_ms:30500}),0);
  assert.equal(f.get("myTime").textContent,"0:31");
  f.advance(1000);f.tick();f.tick();
  assert.equal(f.get("myTime").textContent,"0:30");
  assert.equal(f.buzzes(),1);
  f.showGame(snapshot({version:2,moves:["e2e4"],white_ms:29500}),0);
  f.advance(3000);f.tick();
  assert.equal(f.get("myTime").textContent,"0:30");
  assert.equal(f.get("opTime").textContent,"4:57");
  assert.equal(f.get("opTime").classList.contains("running"),true);
  assert.equal(pool(120,1),"Bullet");assert.equal(pool(300,5),"Blitz");
  assert.equal(pool(600,0),"Rapid");assert.equal(pool(1800,0),"Classical");
  assert.equal(pool(86400,0),"Daily");assert.equal(formatClock(259200,0),"3 days per move");
});
test("flag requests a server decision instead of declaring a local win",async()=>{
  const f=fixture();
  f.showGame(snapshot({white_ms:1000}),0);
  f.reply(snapshot({version:2,result:"0-1",reason:"Time",white_ms:0}));
  f.advance(2000);f.tick();
  assert.equal(f.get("myTime").textContent,"0:00");
  assert.equal(f.current().result,null);
  assert.equal(f.requests[0][0],"read");
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.current().result,"0-1");
  assert.equal(f.get("mateResult").dataset.outcome,"loss");
  assert.equal(f.window.inMatch,false);
  assert.equal(f.get("liveBoard").querySelector(".mateCrown"),null);
});
test("terminal snapshot announces once, crowns winning king and stops both clocks",()=>{
  const f=fixture();let results=0;
  f.window.addEventListener("result84",()=>results++);
  f.showGame(snapshot({side:"b",moves:mateLine.slice(0,3)}),0);
  const end=snapshot({side:"b",moves:mateLine,version:2,result:"0-1",reason:"Checkmate"});
  f.showGame(end,0);f.showGame({...end},0);
  assert.equal(results,1);assert.equal(f.board().isCheckmate(),true);
  assert.equal(f.get("mateResult").dataset.outcome,"win");
  assert.equal(f.get("liveBoard").querySelector(".mateCrown").parentElement.dataset.square,"e8");
  f.advance(5000);f.tick();
  for(const id of ["opTime","myTime"])assert.equal(f.get(id).classList.contains("running"),false);
});
test("reconnect after dropped transport retains moves and rejects stale or invalid suffixes",async()=>{
  const f=fixture(),base=snapshot({version:5,moves:["e2e4","e7e5"]});
  f.showGame(base,0);
  f.sockets[0].close();assert.deepEqual([...f.timeouts.values()],[750]);
  f.advance(1100);f.reply({...base});await f.get("reconnect").click();
  assert.equal(f.sockets.length,2);
  assert.equal(f.board().history().join(" "),"e4 e5");
  f.reply(snapshot({version:4}));await f.run("read",{id:base.id});
  assert.equal(f.board().history().join(" "),"e4 e5");
  f.reply({...base,version:6,moves:[...base.moves,"g1f3","a1a6"]});
  await f.run("read",{id:base.id});
  assert.equal(f.board().history().join(" "),"e4 e5");
  f.reply({...base,version:7,moves:["d2d4","d7d5"]});
  await f.run("read",{id:base.id});
  assert.equal(f.board().history().join(" "),"d4 d5");
});
test("failed move clears preview and resyncs without repeating the move",async()=>{
  const f=fixture();f.showGame(snapshot(),0);
  f.reply(new Error("Failed to fetch"));
  f.tap("e2");f.tap("e4");
  assert.equal(f.preview().get("e4").type,"p");
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.preview(),null);assert.equal(f.board().get("e2").type,"p");
  assert.deepEqual([...f.timeouts.values()].sort((a,b)=>a-b),[200,8000]);
  assert.equal(f.get("liveBoard").getAttribute("aria-disabled"),"true");
  f.tap("d2");f.tap("d4");assert.equal(f.requests.length,1);
  f.reply(snapshot({version:2,moves:["e2e4"]}));
  await f.run("read",{id:f.current().id});
  assert.deepEqual(f.requests.map(r=>r[0]),["move","read"]);
  assert.equal(f.board().history().join(" "),"e4");
  assert.equal(f.get("liveBoard").getAttribute("aria-disabled"),"false");
});
test("online board restores castling, en passant and repetition history from move lists",()=>{
  const f=fixture();
  const castle=["e2e4","e7e5","g1f3","b8c6","f1c4","g8f6","e1g1"];
  f.showGame(snapshot({moves:castle}),0);
  assert.equal(f.board().get("g1").type,"k");
  assert.equal(f.board().get("f1").type,"r");
  f.showGame(snapshot({id:"capture",moves:["e2e4","a7a6","e4e5","d7d5","e5d6"]}),0);
  assert.equal(f.board().get("d6").color,"w");assert.ok(!f.board().get("d5"));
  const loop=["g1f3","g8f6","f3g1","f6g8"];
  f.showGame(snapshot({id:"repeat",moves:[...loop,...loop],result:"1/2-1/2",reason:"Threefold repetition"}),0);
  assert.ok(f.board().isThreefoldRepetition());
});
test("promotion requires a selected piece and sends one move including the requested suffix",async()=>{
  const f=fixture(),moves=["a2a4","h7h5","a4a5","h5h4","a5a6","h4h3","a6b7","h3g2"];
  f.showGame(snapshot({moves}),0);
  f.tap("b7");f.tap("a8");
  let options=f.get("upgrade").children;
  assert.deepEqual(options.map(n=>n.textContent),["Promote to queen","Promote to rook","Promote to bishop","Promote to knight","Cancel promotion"]);
  assert.equal(f.requests.length,0);
  const cancelled=options[0];
  options.at(-1).click();
  cancelled.click();
  assert.equal(f.requests.length,0);
  assert.equal(f.get("upgrade").children.length,0);assert.equal(f.requests.length,0);
  f.tap("b7");f.tap("a8");options=f.get("upgrade").children;
  f.reply(snapshot({version:2,moves:[...moves,"b7a8n"]}));
  options.find(n=>n.textContent==="Promote to knight").click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.requests[0][1].move,"b7a8n");
  assert.equal(f.requests.length,1);
  assert.equal(f.board().get("a8").type,"n");
});
test("a late background read cannot roll back a newer confirmed blitz move",async()=>{
  const f=fixture();f.showGame(snapshot(),0);
  let resolveRead;
  f.reply(new Promise(resolve=>resolveRead=resolve));
  const read=f.run("read",{id:f.current().id});
  f.reply(snapshot({version:2,moves:["e2e4"]}));
  f.tap("e2");f.tap("e4");
  await new Promise(resolve=>setImmediate(resolve));
  resolveRead(snapshot());
  await read;
  assert.equal(f.current().version,2);
  assert.equal(f.board().history().join(" "),"e4");
});
test("successful same-version reconnect clears stale interruption notice",async()=>{
  const f=fixture();f.showGame(snapshot(),0);
  f.reply(new Error("Failed to fetch"));await f.get("reconnect").click();
  assert.match(f.get("netState").textContent,/interrupted/i);
  f.reply(snapshot());await f.get("reconnect").click();
  assert.doesNotMatch(f.get("netState").textContent,/interrupted/i);
});
test("switching directly from a checkmate to a resignation removes the previous crown",()=>{
  const f=fixture();
  f.showGame(snapshot({moves:mateLine,result:"0-1",reason:"Checkmate"}),0);
  assert.ok(f.get("liveBoard").querySelector(".mateCrown"));
  f.showGame(snapshot({id:"later",moves:["e2e4"],result:"1-0",reason:"Resignation"}),0);
  assert.equal(f.get("liveBoard").querySelectorAll(".mateCrown").length,0);
});

test("live action controls retain identity across canonical moves but refresh when a draw offer changes",()=>{
  const f=fixture();f.showGame(snapshot(),0);
  const actions=f.get("gameActions"),offer=[...actions.walk()].find(n=>n.textContent==="Offer draw");
  assert.ok(offer);
  assert.deepEqual(actions.querySelector(".matchBar").children.map(n=>n.textContent),
    ["Resign","Offer draw","Rematch","Settings"]);
  assert.equal(actions.querySelector(".matchBar").children[2].disabled,true);
  f.showGame(snapshot({version:2,moves:["e2e4"]}),0);
  assert.equal([...actions.walk()].find(n=>n.textContent==="Offer draw"),offer);
  f.showGame(snapshot({version:3,moves:["e2e4"],offer:"received"}),0);
  assert.ok([...actions.walk()].find(n=>n.textContent==="Accept draw"));
  assert.ok(![...actions.walk()].includes(offer));
});

test("a stalled subscription closes and falls back to a timely read",()=>{
  const f=fixture();f.showGame(snapshot(),0);
  const socket=f.sockets[0];socket.onopen();
  const watchdog=[...f.timeouts].find(([,ms])=>ms===8000);
  assert.ok(watchdog);
  const [fn]=watchdog;f.timeouts.delete(fn);f.advance(8000);fn();
  assert.equal(socket.readyState,3);
  assert.deepEqual([...f.timeouts.values()],[750]);
});
test("only a matching join acknowledgment stops the subscription watchdog",()=>{
  const f=fixture();f.showGame(snapshot(),0);
  const socket=f.sockets[0];socket.onopen();
  const join=socket.sent[0];
  socket.onmessage({data:JSON.stringify({topic:join.topic,event:"phx_reply",ref:"unrelated",payload:{status:"ok"}})});
  assert.ok([...f.timeouts.values()].includes(8000));
  socket.onmessage({data:JSON.stringify({topic:join.topic,event:"phx_reply",ref:join.ref,payload:{status:"ok"}})});
  assert.ok(![...f.timeouts.values()].includes(8000));
  assert.ok([...f.timeouts.values()].includes(0));
});

test("a lost queue acknowledgement waits for lobby recovery instead of repeating the queue write",async()=>{
  const f=fixture();
  f.reply(new Error("Failed to fetch"));
  await f.run("queue",{seconds:300,inc:0,rated:false});
  assert.match(f.get("netState").textContent,/Search not confirmed/);
  assert.deepEqual([...f.timeouts.values()],[700]);
  await f.run("queue",{seconds:300,inc:0,rated:false});
  await f.run("friend",{seconds:300,inc:0,rated:false});
  assert.equal(f.requests.length,1);
  // Explicit reconnect checks the lobby, not a second write.
  f.reply(new Error("Failed to fetch"));
  await f.get("reconnect").click();
  assert.deepEqual(f.requests.map(x=>x[0]),["queue","lobby"]);
  assert.deepEqual([...f.timeouts.values()],[5000]);
});

test("only a running clock shows tenths below ten seconds",()=>{
  const f=fixture();
  f.showGame(snapshot({white_ms:9870,black_ms:8000}),0);
  f.tick();
  assert.equal(f.get("myTime").textContent,"0:09.8");
  assert.equal(f.get("opTime").textContent,"0:08");
  f.advance(900); f.tick();
  assert.equal(f.get("myTime").textContent,"0:08.9");
});

test("browsing is read-only and the next confirmed move restores live play",()=>{
  const f=fixture(),moves=["e2e4","e7e5","g1f3"];
  f.showGame(snapshot({moves}),0);
  const score=f.get("liveMoves"),current=()=>score.querySelector("[aria-current]").dataset.ply;
  const fen=f.board().fen();
  score.querySelector('[data-ply="0"]').click();
  assert.equal(Number(current()),0);
  assert.equal(f.board().fen(),fen);
  f.tap("b1");f.tap("c3");
  assert.equal(f.requests.length,0);
  f.showGame(snapshot({moves:[...moves,"b8c6"],version:2}),0);
  assert.equal(Number(current()),3);
  assert.equal(f.board().get("c6").type,"n");
  assert.equal(f.get("gameActions").querySelector("[data-history]").textContent,"Moves");
});
