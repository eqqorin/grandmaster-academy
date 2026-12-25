import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {linkDevices} from '../devices246.js';
const source=readFileSync(new URL('../account.js',import.meta.url),'utf8');
const part=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
function device(owner,server){
 const map=new Map(),localStorage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const env={localStorage,window:{academyLocalProfile:owner},session:{user:{id:owner}},navigator:{onLine:true},
  location:{reload(){env.reloads++}},reloads:0,document:{hidden:false},el:()=>null,Event,CustomEvent,crypto,info:()=>{},soon85:()=>{},
  remote:server.row,refresh:async()=>{env.remote=server.row},api:async(path,body)=>{
   assert.equal(body.player,owner);
   if(body.expected!==(server.row?.revision??0))throw Error('stale');
   server.row={revision:body.expected+1,payload:body.snapshot};return server.row.revision;
  }};
 const methods=vm.runInNewContext([part('const keys = [','function action('),
  part('let syncBase =','// Recheck on return'),
  '({snapshot,validate,reconcile246,restore,prepareProfile98,enableAutoSync,autoSave,applyLive286})'].join('\n'),env);
 return {...methods,map,env,put:(k,v)=>map.set(k,JSON.stringify(v))};
}
test('offline PC progress uploads on reconnect and initializes the phone without another account or pending moves',async()=>{
 const server={row:null},pc=device('a',server);
 await pc.enableAutoSync();
 pc.env.navigator.onLine=false;
 pc.put('gm-vision78:a:w',18);pc.put('gm-vision78:b:w',99);pc.put('gm84:a:pendingMove','private');
 pc.put('gm84:a:habits264',{target:3,paused:false});
 pc.put('gm84:a:reviews',[{id:'r',themes:[]}]);
 pc.put('gm84:a:rush200:3',[500,900]);
 pc.put('gm84:a:modeHistory279',[{id:'m',mode:'hill',at:123,detail:'Draw'}]);
 pc.put('gm-drills66:a',{curriculum142:{unit:[2,1,1,1,1,2,1,5]}});
 await pc.autoSave();assert.equal(server.row,null);
 pc.env.navigator.onLine=true;await pc.autoSave();
 assert.equal(server.row?.revision,1);
 assert.doesNotMatch(JSON.stringify(server.row),/private|99/);
 const phone=device('a',server);
 assert.ok(phone.prepareProfile98('a'));
 assert.equal(phone.map.get('gm-vision78:a:w'),'18');
 assert.equal(JSON.stringify(phone.snapshot()),JSON.stringify(pc.snapshot()));
 await phone.enableAutoSync();phone.put('gm-vision78:a:w',24);
 phone.env.session.user.id='b';await phone.autoSave();assert.equal(server.row.revision,1);
});
test('two devices retain distinct coach steps, best runs and curriculum tuples',()=>{
 const d=device('a',{}),base=d.snapshot();
 const extra=(i)=>({session:{day:2,ids:['a','b'],done:[i?'b':'a']},visionBlack:i?12:19,
  'rush200:3':i?[5,10]:[4,9],reviews:[{id:String(i),themes:[]}],
  drills:{curriculum142:{course:i?[6,1,0,2,0,null,0,7]:[5,1,2,2,1,5,1,7]}}});
 const r=d.reconcile246(base,{...base,training85:extra(0)},{...base,training85:extra(1)}).training85;
 assert.equal(r.visionBlack,19);assert.equal(r['rush200:3'][1],9);
 assert.equal(r.session.done.length,2);assert.equal(r.reviews.length,2);
 assert.deepEqual([...r.drills.curriculum142.course],[6,2,0,2,1,5,0,7]);
});
test('device outbox skips unreadable and wrong-owner records and restores latest practice level',async()=>{
 globalThis.window={};globalThis.document={hidden:false};
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true}});
 const map=new Map([['gm246:a:out:bad','{'],['gm246:a:out:x',JSON.stringify({args:{owner:'b',key:'x'}})]]);
 const store={get length(){return map.size},key:i=>[...map.keys()][i],getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const calls=[],q=linkDevices('a',async(op,args)=>{
   if(op==='pull')return {rows:[2,1].map((n,i)=>({seq:i+1,kind:'plan',body:{levelAt:n,level:n===2?600:200,progress:{},history:[],cards:[]}}))};
   calls.push(args.owner);return {ack:args.key};
 },()=>true,store);
 assert.ok(await q.submit('library',{done:{'book:1':true}},'ok'));
 await q.pull();assert.deepEqual(calls,['a']);
 assert.equal(JSON.parse(map.get('gm-lessons243:a')).level,600);
});

test('live merges preserve local lessons and concurrent reviews without a reload or leaking across users',async()=>{
 const server={row:null},pc=device('a',server),phone=device('a',server);
 const changes=[];
 phone.env.window.dispatchEvent=e=>{if(e.type==='progressLive286')changes.push(e.detail.changed)};
 await phone.enableAutoSync();await pc.enableAutoSync();
 const study={wins:{},tries:{},days:{},rating:1000};
 pc.put('gm-study',{...study,wins:{unit1:'2026-12-24'},review286:{line:'same',ply:3}});
 pc.put('gm84:a:reviews',[{id:'review',themes:['Promotion']}]);
 pc.put('gm-three-v1:a',{history:[],memory:[],focus:'auto',daily:{day:3,results:[{}],index:1}});
 phone.put('gm-study',{...study,wins:{unit2:'2026-12-24'}});
 phone.put('gm84:a:session',{ids:['one'],done:['one'],day:3});
 await pc.autoSave();
 phone.env.remote=server.row;
 assert.equal(phone.applyLive286('b',null),false);
 phone.env.document.hidden=true;assert.equal(phone.applyLive286('a',null),false);
 phone.env.document.hidden=false;phone.env.window.inMatch=true;
 assert.equal(phone.applyLive286('a',null),false);
 phone.env.window.inMatch=false;
 assert.equal(phone.applyLive286('a',null),true);
 assert.equal(phone.env.reloads,0);
 assert.ok(changes[0].includes('review286')&&changes[0].includes('daily246'));
 assert.equal(phone.snapshot().training85.reviews[0].id,'review');
 assert.deepEqual(Object.keys(phone.snapshot()['gm-study'].wins).sort(),['unit1','unit2']);
 assert.equal(phone.applyLive286('a',server.row),false);
 await phone.autoSave();
 assert.equal(server.row.revision,2);
 assert.equal(server.row.payload.training85.session.done[0],'one');
});
test('a late archive reply after an account switch cannot change a profile',async()=>{
 globalThis.document={hidden:false};globalThis.window={};
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true}});
 let active=true;
 const q=linkDevices('a',async()=>{active=false;return {rows:[{seq:1,kind:'library',body:{done:{'a:b':true}}}]}},
  ()=>active,{getItem:()=>null,setItem:()=>assert.fail('stale archive write')});
 await q.pull();
});
