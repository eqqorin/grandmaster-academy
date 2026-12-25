import assert from 'node:assert/strict';
import fs from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const read=p=>fs.readFileSync(p,'utf8');
for(const slug of ['academy-kingdom','academy-public']){
 const src=read('supabase/functions/'+slug+'/index.ts').replace(/^import .*$/gm,'');
 const js=stripTypeScriptTypes(src,{mode:'transform'});
 let handler,code=500;
 const runtime={env:{get:()=> 'fixture'},serve:f=>{handler=f}};
 const fake=async()=>{if(code===0)throw Error('unreachable');return new Response('{}',{status:code})};
 Function('Deno','fetch','console',js)(runtime,fake,{error:()=>{}});
 const call=(body,token='Bearer fixture')=>handler(new Request('https://test.invalid/',{method:'POST',headers:{origin:'https://gmacademy.app',authorization:token},body}));
 const body=JSON.stringify({op:slug==='academy-public'?'read':'realm'});
 assert.equal((await call('{')).status,400);
 assert.equal((await call('null')).status,400);
 assert.equal((await call(body,'')).status,401);
 for(code of [0,500,502,429,401]){
   const res=await call(body);
   assert.equal(res.status,code===429?429:code===401?401:503);
   if(code===429)assert.equal(res.headers.get('Retry-After'),'60');
 }
}
const account=read('account.js');
const fn=account.slice(account.indexOf('async function checkDashboard()'),account.indexOf('// Persist locally first.'));
for(const [revision,pending,expected] of [[2,false,0],[3,false,1],[2,true,1]]){
 let calls=0;
 const run=Function('api','refresh','localStorage',`
 const session={user:{id:'a'}}, syncOwner='a',window={academyLocalProfile:'a'},document={querySelector:()=>null},navigator={onLine:true};
 let syncing=false,remote={revision:2};
 const el=()=>null,baselineKey=()=> 'base';
 ${fn}
 return checkDashboard();
 `);
 await run(async path=>{assert(!path.includes('payload'));return [{owner:'a',revision}]},async()=>{calls++},{getItem:()=>pending});
 assert.equal(calls,expected);
}
const fileCode=read('learning244.js');
const valid=Function(fileCode.slice(fileCode.indexOf('async function validFile285'),fileCode.indexOf('function files(d)'))+';return validFile285')();
assert(await valid(new Blob(['1. e4 *']),'pgn'));
assert(!await valid(new Blob(['bad']),'png'));
assert(!await valid(new Blob(['<html>']),'txt'));
assert(!await valid(new Blob(['{']),'json'));
const gallery=read('gallery.js');
const rpc=Function('fetch','const project="",publishable="";'+gallery.slice(gallery.indexOf('const inFlight285'),gallery.indexOf('const glyphs'))+';return rpc');
let calls=0;
const request=rpc(async()=>{calls++;return Response.json({})});
await Promise.all([request('academy_flags',{},'a'),request('academy_flags',{},'a')]);
assert.equal(calls,1);
await Promise.all([request('academy_chat113',{op:'post'},'a'),request('academy_chat113',{op:'post'},'a')]);
assert.equal(calls,3);
console.log('PASS read coalescing, Edge HTTP classification, dashboard revision and pending receipts, file formats');
