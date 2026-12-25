import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createMatchConnection} from './connection146.js';
import {createReadDeadline} from './read-deadline178.js';

// Run the match controller without starting the site's lobby or account services.
const source=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const online=source('online.js');
function part(start,end,s=online){
  const a=s.indexOf(start), b=s.indexOf(end,a+1);
  assert.ok(a>=0 && b>a,start);
  return s.slice(a,b);
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const noop=()=>{};
const snapshot={id:'A',side:'w',version:3,seconds:300,moves:[],white_ms:91000,black_ms:75000};
function client(){
  const nodes={}, calls=[], chats=[], sockets=[], timers=new Map();
  const el=id=>nodes[id]??={querySelector:()=>null,dataset:{},classList:{remove:noop,toggle:noop},toggleAttribute:noop,
    setAttribute:noop,getAttribute:noop,replaceChildren:noop,textContent:'player'};
  class Socket {
    constructor(){sockets.push(this)}
    close(){this.readyState=3;this.onclose()}
  }
  const ctx=vm.createContext({createMatchConnection,createReadDeadline,AbortController,
    browsing:null,analysis:null,restoreHistory:noop,renderScore:()=>{el('liveMoves').textContent=vm.runInContext('notation.join(" ")',ctx)},window:{inMatch:true,academyBrilliance:()=>false},document:{hidden:false},navigator:{onLine:true},
    performance:{now:()=>0},setTimeout:(fn,ms)=>{timers.set(fn,ms);return fn},
    clearTimeout:fn=>timers.delete(fn),clearInterval:noop,WebSocket:Socket,
    project:'https://example.invalid',publishable:'',el,snapshot,
    request:op=>{const p=Promise.withResolvers();calls.push({...p,op});return p.promise},
    chat:(g,recovered)=>chats.push([g.id,recovered]),monitor:()=>({note:noop}),clockFilter:()=>()=>0,
    cancelPickup:noop,cancelSelection:noop,publicSearch99:()=>false,clearBotOffer:noop,
    disposePractice99:noop,bindSeat:noop,searchBadge:noop,paint:noop,button:()=>({dataset:{}}),syncMatchBar:noop,matchBar:noop,openHistory:noop,connection301:noop,
    formatClock:noop,requestAnimationFrame:noop,cancelAnimationFrame:noop,takeReply:noop,
    pre:{ready:()=>false,waiting:noop,clear:noop},trackingSearch:()=>false});
  ctx.createReadDeadline=()=>createReadDeadline(ctx.performance.now,ctx.setTimeout,ctx.clearTimeout);
  const run=code=>vm.runInContext(code,ctx);
  run([part('function status(','function displayCounts'),part('let scrollMovesFrame','const chat='),
    part('const live =','// The waiting room'),part('function disconnect()', 'let gameFlags'),
    part('function recordMove(', 'function pgn('),part('function matchTime(', '// Only increase'),
    `let seat=null, signalWait=null, uncertainSearch=false,searchPreset=null;
     visible=true;game=snapshot;connection.accept(game);
     board={turn:()=>notation.length%2?'b':'w',move:m=>({san:m.to,color:'w'}),isCheck:()=>false};
     watch(game.id);online=true;`].join('\n'));
  return {run,calls,chats,sockets,nodes,timers};
}
test('stream loss locks input, catches up moves, clocks and chat, retries socket independently',async()=>{
  const c=client();
  c.sockets[0].close();
  assert.equal(c.nodes.connectionMode146.textContent,'Reconnecting…');
  assert.equal(c.run('inputBlocked()'),true);
  c.calls[0].resolve({...snapshot,version:4,moves:['e2e4']});
  await flush();
  assert.equal(c.nodes.liveMoves?.textContent,'1. e4',c.nodes.netState.textContent);
  assert.equal(c.nodes.myTime.textContent,'1:31');
  assert.equal(c.nodes.opTime.textContent,'1:15');
  assert.deepEqual(c.chats,[['A',true]]);
  assert.equal(c.run('inputBlocked()'),false);
  const retry=[...c.timers].find(([,ms])=>ms===1000);
  retry[0]();
  assert.equal(c.sockets.length,2);
  c.sockets[1].close();
  assert.equal(c.run('inputBlocked()'),false);
  assert.ok([...c.timers.values()].includes(2000));
});
test('a lost move acknowledgement never replays a write or unlocks early',async()=>{
  const c=client();
  const write=c.run('run("move",{id:"A",move:"e2e4"})');
  c.sockets[0].close();
  c.calls[0].resolve({...snapshot,version:4,moves:['e2e4']});
  await write;
  assert.equal(c.run('inputBlocked()'),true);
  const due=[...c.timers].find(([,ms])=>ms===0);
  due[0]();
  assert.deepEqual(c.calls.map(x=>x.op),['move','read']);
  c.calls[1].resolve(snapshot);
  await flush();
  assert.equal(c.run('inputBlocked()'),false);
  assert.deepEqual(c.chats,[['A',true]]);
});
test('late, stale and wrong-room responses cannot release recovery',async()=>{
  const c=client();
  const first=c.run('run("read",{id:"A"})');
  c.sockets[0].close();
  c.calls[0].resolve(snapshot);
  await first;
  assert.equal(c.run('inputBlocked()'),true);
  c.calls[1].resolve({...snapshot,version:2});
  await flush();
  assert.equal(c.run('inputBlocked()'),true);
  const next=c.run('run("read",{id:"A"})');
  c.calls[2].resolve({...snapshot,id:'B'});
  await next;
  const incomplete=c.run('run("read",{id:"A"})');
  c.calls[3].resolve({...snapshot,white_ms:null});
  await incomplete;
  assert.equal(c.run('inputBlocked()'),true);
  assert.deepEqual(c.chats,[]);
});
test('leaving the match cancels pending retries',()=>{
  const c=client();
  c.sockets[0].close();
  const callbacks=[...c.timers.keys()];
  c.run('disconnect()');
  callbacks.forEach(fn=>fn());
  assert.equal(c.sockets.length,1);
});

function chatClient(){
  const calls=[],messages=[];
  const context=vm.createContext({AbortController,document:{hidden:false},navigator:{onLine:true},
    box:{open:true},signedIn:()=>true,clearTimeout:noop,setTimeout:noop,el:()=>({}),snapshot,
    draw:data=>messages.push(data),request:(_,args,controller)=>{
      const pending=Promise.withResolvers();
      calls.push({...pending,controller,task:args.task});
      return pending.promise;
    }});
  const run=code=>vm.runInContext(code,context);
  run(`let room={id:'A',ended:false},sequence=0,reading=null,sending=false,view='open',
        timer,readFailures=0,refreshAfterSend=false;
       const pendingLines=new Map(), busy=value=>sending=value;`+
      part('const polling=', 'box.ontoggle',source('contact.js')));
  return {calls,messages,run};
}
test('recovery replaces stale chat reads and respects muted rooms',async()=>{
  const c=chatClient();
  const first=c.run('sync()');
  c.run('setMatch(snapshot,true)');
  assert.ok(c.calls[0].controller.signal.aborted);
  c.calls[1].resolve('current');
  c.calls[0].resolve('stale');
  await first;
  await flush();
  assert.deepEqual(c.messages,['current']);
  c.run('view="muted";setMatch(snapshot,true)');
  assert.equal(c.calls.length,2);
});
test('a chat write finishes once before the recovery read',async()=>{
  const c=chatClient();
  const send=c.run('sync("send",{nonce:"once"})');
  c.run('setMatch(snapshot,true);setMatch(snapshot,true)');
  assert.equal(c.calls.length,1);
  c.calls[0].resolve('sent');
  await send;
  assert.deepEqual(c.calls.map(x=>x.task),['chat_send','chat_read']);
  c.calls[1].resolve('restored');
  await flush();
  assert.deepEqual(c.messages,['sent','restored']);
});
