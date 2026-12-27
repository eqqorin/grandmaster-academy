// Exercise the actual timer callbacks with virtual time and a synthetic signed-in account.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {linkDevices} from '../../devices246.js';
const file=p=>fs.readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const source=file('account.js'),learning=file('learning244.js');
const part=(text,start,end)=>{const a=text.indexOf(start),b=text.indexOf(end,a+1);assert(a>=0&&b>a);return text.slice(a,b)};
const hooks=part(source,'let archivePoll330;', '// Persist locally').replace('export function','function');
const timers=part(source,'// Metadata only on unchanged accounts.', 'window.addEventListener("online"');
const install=part(learning,' let lastBatch330=', ' const resume=');
const watchdog=part(learning,' setInterval(()=>{\n   if(document.hidden||window.inMatch||!navigator.onLine',' setInterval(resume,45000)');
const owner='player-a',data=new Map(),key='gm246:'+owner+':cursor';
const store={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k),key:i=>[...data.keys()][i],get length(){return data.size}};
const win={academyLocalProfile:owner,inMatch:false,addEventListener(){},dispatchEvent(){}};
const doc={hidden:false};
globalThis.window=win;
globalThis.document=doc;
Object.defineProperty(globalThis,'navigator',{value:{onLine:true},configurable:true});
const tick={},progress={owner,revision:1,modified:'x'};
let now=0,meta=0,pulls=0,combined=0,refreshes=0,next=[],failure,respond,reads=0;
const devices=linkDevices(owner,async(op,args)=>{
 assert.equal(op,'pull');pulls++;return {rows:next.filter(r=>r.seq>args.after).slice(0,16)};
},()=>win.academyLocalProfile===owner,store);
const ctx=vm.createContext({window:win,document:doc,navigator,localStorage:store,performance:{now:()=>now},
 owner,devices,Date:{now:()=>now},session:{user:{id:owner}},syncOwner:owner,remote:progress,syncing:false,
 setInterval:(fn,ms)=>tick[ms]=fn,signedIn:()=>true,baselineKey:()=>owner,refreshRecords286:async()=>reads++,
 refresh:async()=>{refreshes++},applyLive286:()=>true,api:async(path,body)=>{
   if(path.startsWith('/rest/v1/academy_progress?')){meta++;return [progress]}
   assert.equal(path,'/rest/v1/rpc/academy_poll330');
   combined++;
   if(failure)throw Object.assign(Error('fixture'),{status:failure});
   if(respond)return respond(body);
   return {owner,after:body.after_seq,progress,rows:next.filter(r=>r.seq>body.after_seq).slice(0,16)};
 }});
vm.runInContext(hooks+'\n'+timers+'\nconst account330={registerArchivePoll330};\n'+install+'\n'+watchdog,ctx);
const drain=()=>new Promise(resolve=>setImmediate(resolve));
for(now=1000;now<=60000;now+=1000){
 if(now%4000===0){tick[4000]();await drain()}
 if(now%5000===0){tick[5000]();await drain()}
}
assert.deepEqual([meta,pulls,combined,reads,refreshes],[0,0,15,12,0]);
console.log('Idle minute: 15 periodic calls vs 27 separate checks. Records timer retained.');
const event=n=>({seq:n,kind:'puzzle',body:{fen:'position'+n,moves:[],time:n}});
next=Array.from({length:17},(_,i)=>event(i+1));
await ctx.checkDashboard(true);await drain();
assert.equal(data.get(key),'17');assert.equal(pulls,1);
assert.equal(JSON.parse(data.get('gm84:'+owner+':puzzles99')).entries.length,17);
const stale=devices.preparePoll();data.set(key,'18');await stale.accept([event(19)]);
assert.equal(data.get(key),'18');
await ctx.checkDashboard();assert.equal(meta,1);
data.set(owner+':pending246','true');await ctx.checkDashboard(true);assert.equal(refreshes,1);
data.delete(owner+':pending246');
const snapshot=[combined,meta,pulls];
for(const [obj,prop,val] of [[win,'inMatch',true],[doc,'hidden',true],[navigator,'onLine',false],[win,'academyLocalProfile','b']]){
 const saved=obj[prop];obj[prop]=val;tick[4000]();tick[5000]();await drain();obj[prop]=saved;
}
assert.deepEqual([combined,meta,pulls],snapshot);
failure=404;now+=6000;await ctx.checkDashboard(true);assert.equal(meta,2);
const missed=combined;failure=0;await ctx.checkDashboard(true);assert.equal(meta,3);assert.equal(combined,missed);
tick[5000]();await drain();assert.equal(pulls,2);
now+=61000;failure=429;await ctx.checkDashboard(true);assert.equal(meta,3);
now+=61000;failure=0;let release;
respond=()=>new Promise(r=>release=r);
const running=ctx.checkDashboard(true);const inFlight=combined;await ctx.checkDashboard(true);assert.equal(combined,inFlight);
win.academyLocalProfile='b';release({owner,after:18,progress,rows:[event(19)]});
await running;await drain();assert.equal(data.get(key),'18');
win.academyLocalProfile=owner;now+=61000;
respond=()=>({owner:'b',after:18,progress,rows:[event(19)]});
await ctx.checkDashboard(true);await drain();assert.equal(data.get(key),'18');
console.log('PASS pagination, stale cursor, foreground read, pending write, offline, hidden, match, account change, 404 fallback, 429, overlapping reads and owner validation');
