// Node test. No browser credentials or real service calls.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
let token=null;
globalThis.fakeSession = async () => token;
const source=(await readFile(new URL('sync140.js',import.meta.url),'utf8'))
  .replace(/^import \{ access .*?;$/m,'const access = globalThis.fakeSession;')
  .replace(/^import \{ project, publishable .*?;$/m,"const project='https://test.invalid', publishable='mock-public';");
const {cloud,createCloud}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
let calls=0, response;
globalThis.fetch=async(url,options)=>{
  calls++;
  assert.equal(url,'https://test.invalid/rest/v1/rpc/academy_study140');
  assert.equal(options.headers.Authorization,'Bearer test-session');
  assert.equal(options.headers.apikey,'mock-public');
  assert.equal(options.cache,'no-store');
  assert.equal(options.method,'POST');
  const {action,args}=JSON.parse(options.body);
  assert.equal('actor' in args,false);
  return new Response(JSON.stringify(response??{action,args}),{status:200});
};
await assert.rejects(cloud.get('x'),{code:'auth'});
assert.equal(calls,0);
token='test-session';
assert.deepEqual(await cloud.info(),{action:'info',args:{}});
assert.deepEqual(await cloud.list(),{action:'list',args:{scope:'mine',query:'',offset:0}});
assert.deepEqual(await cloud.share('x',33,'Sam','editor'),{action:'share',args:{id:'x',revision:33,name:'Sam',role:'editor'}});
assert.deepEqual(await cloud.save(null,0,{title:'test'}),{action:'save',args:{id:null,revision:0,doc:{title:'test'}}});
assert.deepEqual(await cloud.remove('x',34),{action:'remove',args:{id:'x',revision:34}});
response={error:'conflict'};
await assert.rejects(cloud.save('x',2,{}),{code:'conflict'});
globalThis.fetch=async()=>{throw new Error('offline')};
await assert.rejects(cloud.info(),{code:'unavailable'});
const queue=new Map();
let t=0;
globalThis.setTimeout=(fn,ms)=>{assert(ms>=10000);queue.set(++t,fn);return t};
globalThis.clearTimeout=k=>queue.delete(k);
globalThis.document={hidden:false};
Object.defineProperty(globalThis,'navigator',{value:{onLine:true},configurable:true});
async function turn(){
  const [key,fn]=queue.entries().next().value;
  queue.delete(key);
  await fn();
}
let rev=2, updateCount=0, error, polls=0;
const watcher=createCloud(async(action,args)=>{
  polls++;
  assert.deepEqual({action,args},{action:'get',args:{id:'x',revision:rev}});
  if(polls===1) return {unchanged:true};
  if(polls===2) return {revision:3};
  if(polls===3) {rev=4;return {revision:3}};
  if(polls===4) return {error:'access'};
});
const stop=watcher.watch('x',()=>rev,r=>{rev=r.revision;updateCount++},e=>{error=e.code});
document.hidden=true;
await turn();
assert.equal(polls,0);
document.hidden=false;
await turn();
assert.equal(updateCount,0);
await turn();
assert.equal(rev,3);
assert.equal(updateCount,1);
await turn();
assert.equal(rev,4);
assert.equal(updateCount,1);
await turn();
assert.equal(error,'access');
assert.equal(queue.size,0);
stop();
const cancel=watcher.watch('y',()=>1,()=>assert.fail());
cancel();
assert.equal(queue.size,0);
console.log('sync140: signed-in transport, request shapes, failure states, polling, stale responses and revocation passed.');
