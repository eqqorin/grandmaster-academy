import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Chess} from '../assets/chess.mjs';
import {positionKey,part,stride} from '../position-key143.js';
import {canonicalPosition,validateManifest,readMatches,positionSearch,continuations,tablebasePosition,interpretTablebase,getTablebase} from '../positions143.js';
import {historyAtPosition} from '../archive142.js';
const start=new Chess(),fen=start.fen();
const raw=(id,code,key=positionKey(fen))=>{
  const b=new ArrayBuffer(stride),v=new DataView(b);
  v.setUint32(0,key[0],true);v.setUint32(4,key[1],true);v.setUint32(8,(id|(code<<17))>>>0,true);return b;
};
const coded=12|(28<<6),record=raw(7,coded),sizes=Array(128).fill(12);
const mockManifest={version:143,games:102000,license:'CC BY-SA 4.0',sizes,positions:128};
assert.deepEqual(readMatches(record,12,positionKey(fen),start),[{id:7,move:'e2e4',san:'e4'}]);
assert.throws(()=>readMatches(record,24,positionKey(fen),start));
assert.deepEqual(readMatches(record,12,[0,0],start),[]);
assert.throws(()=>readMatches(raw(102000,coded),12,positionKey(fen),start));
assert.throws(()=>readMatches(raw(7,1|(17<<6)),12,positionKey(fen),start));
assert.throws(()=>validateManifest({...mockManifest,sizes:[12]}));
assert.throws(()=>canonicalPosition('not a FEN'));
const altered=fen.replace('0 1','43 40');assert.deepEqual(canonicalPosition(altered).key,canonicalPosition(fen).key);
const calls=[],search=positionSearch(async(name,kind)=>{calls.push(name);return kind==='json'?mockManifest:record});
assert.equal((await search(fen)).length,1);assert.equal((await search(altered)).length,1);
assert.deepEqual(calls,['manifest.json',part(positionKey(fen))+'.bin']);
const data=[{id:0,move:'e2e4',san:'e4'},{id:1,move:'e2e4',san:'e4'},{id:2,move:'d2d4',san:'d4'},{id:3,move:'',san:''}];
const rows=[[],[],[],[]];rows[0][5]=1;rows[1][5]=0;rows[2][5]=-1;
assert.deepEqual(continuations(data,rows,[0,1]),[{move:'e2e4',san:'e4',total:2,white:1,black:0,draw:1}]);
start.move('e4');start.move('c5');assert.deepEqual(historyAtPosition(['e4','c5','Nf3'],start.fen()),{index:0,history:['e4','c5']});
assert.throws(()=>historyAtPosition(['d4'],start.fen()));
const end='7k/8/8/8/8/4K3/5PP1/1R6 w - - 0 1',game=tablebasePosition(end);
const reply={category:'win',moves:game.moves({verbose:true}).map(m=>({uci:m.lan,category:'loss',dtz:-2}))};
assert.equal(interpretTablebase(game,reply).moves[0].category,'win');
assert.throws(()=>interpretTablebase(game,{...reply,moves:[{uci:'a1a8',category:'loss'}]}));
assert.throws(()=>tablebasePosition(fen));
let requests=0;
assert.equal((await getTablebase(end,{request:async(url,options)=>{requests++;assert.equal(url.host,'tablebase.lichess.ovh');assert.equal(url.searchParams.get('fen'),game.fen());assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');return {ok:true,json:async()=>reply}}})).category,'win');
await assert.rejects(getTablebase(fen,{request:async()=>{requests++;throw Error()}}));assert.equal(requests,1);
if(process.argv.includes('--real')){
  const loader=async(name,kind)=>{
    const b=readFileSync(new URL('../assets/positions143/'+name,import.meta.url));
    return kind==='json'?JSON.parse(b.toString()):b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
  };
  const real=positionSearch(loader),all=await real(fen);assert.equal(all.length,102000);
  assert(all.filter(r=>r.move==='e2e4').length>20000);
  const opening=await real(start.fen());assert(opening.length>1000&&opening.length<all.length);
  assert.equal(new Set(opening.map(r=>r.id)).size,opening.length);
}
console.log('Position canonicalization, archival lookup, continuations, replay, cache and tablebase contracts passed.');
