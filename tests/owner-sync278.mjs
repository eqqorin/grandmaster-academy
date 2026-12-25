import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../account.js',import.meta.url),'utf8');
const refresh=source.slice(source.indexOf('async function refresh()'),source.indexOf('function clear()'));
test('personal sync scopes elevated sessions and rejects missing or mismatched owners',async()=>{
 const owner='signed-in-player', session={user:{id:owner}};
 let rows=[], path;
 const ctx={session,window:{academyLocalProfile:owner},remote:undefined,
   el:()=>({}),api:async p=>{path=p;return rows},baselineKey:()=>'',localStorage:{getItem:()=>null}};
 const read=vm.runInNewContext(refresh+';refresh',ctx);
 await read();
 assert.equal(new URL(path,'https://academy.test').searchParams.get('owner'),'eq.'+owner);
 assert.equal(ctx.remote,null);
 const mine={owner,revision:3},other={owner:'different-player',revision:1};
 for(rows of [[other],[other,mine],[{revision:5}],null]){
   await assert.rejects(read(),/ownership/);
   assert.equal(ctx.remote,undefined);
 }
 rows=[mine];await read();assert.equal(ctx.remote,mine);
 ctx.api=async()=>{session.user.id='changed';return rows};
 await assert.rejects(read(),/ownership/);
 assert.equal(ctx.remote,undefined);
});