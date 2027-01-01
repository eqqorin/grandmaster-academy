// Compare all unique choices with at least three legal moves at depth one.
// Use the same 8-byte records for both colors, mirrored through the ranks.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const [input,color,previous,release]=process.argv.slice(2);
assert(['black','white'].includes(color));
const flip=color==='black'?56:0;
const engines=[];
const digest=b=>createHash('sha256').update(b).digest('hex');
const modules=[];
for (const dir of [previous,release]) {
  const api=await import(pathToFileURL(resolve(dir,'gma_engine.js')));
  const module=readFileSync(resolve(dir,'gma_engine_bg.wasm'));
  modules.push(digest(module));
  api.initSync({module});
  engines.push(api);
}
const coords=Array.from({length:64},(_,i)=>'abcdefgh'[i%8]+(1+(i>>3)));
const raw=readFileSync(input);
assert.equal(raw.length%8,0);
function fen(row) {
  const board=Array(64).fill('');
  for(let i=0;i<4;i++)board[row[i]^flip]=(flip?'ppkK':'PPKk')[i];
  let s='';
  for(let y=56;y>=0;y-=8) {
    let count=0;
    for(let x=0;x<8;x++) {
      const p=board[y+x];
      if (!p){count++;continue;}
      if(count)s+=count;
      s+=p;
      count=0;
    }
    if(count)s+=count;
    if(y)s+='/';
  }
  return s+((+!!flip)^row[4]?' b':' w')+' - - 0 1';
}
const stats=['win','draw'].map(kind=>({kind,count:0,previous:0,release:0,gains:0,losses:0,misses:[]}));
let last=-1;
for(let i=0;i<raw.length;i+=8){
  const row=raw.subarray(i,i+8);
  const key=((((row[1]*64+row[0])*64+row[2])*64+row[3])*2+row[4]);
  assert(key>last);
  last=key;
  const b=fen(row);
  const target=coords[row[5]^flip]+coords[row[6]^flip]+(' qrbn'[row[7]].trim());
  const r=stats[row[4]];
  const choices=engines.map(api=>{
    const s=api.search_worker(b,[],1,10000,1000000,0,false,'',undefined,false,0);
    assert.equal(s.depth,1);
    return s.bestMove;
  });
  r.count++;
  r.previous+=Number(choices[0]===target);
  r.release+=Number(choices[1]===target);
  r.gains+=Number(choices[1]===target && choices[0]!==target);
  r.losses+=Number(choices[0]===target && choices[1]!==target);
  if(choices[1]!==target && r.misses.length<8)r.misses.push({b,target,choices});
  if((i+8)%800000===0)console.error((i+8)/8,r.losses,r.count-r.release);
}
console.log(JSON.stringify({color,digest:digest(raw),modules,stats},null,2));
