import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const positions=JSON.parse(readFileSync(new URL('captures.json',import.meta.url)));
assert.equal(positions.length,4096);
const api=await import(pathToFileURL(resolve(process.argv[2],'gma_engine.js')));
api.initSync({module:readFileSync(resolve(process.argv[2],'gma_engine_bg.wasm'))});
const out=[];
for(const depth of [1,4]) {
 const counts=[[0,0],[0,0]],found=[[0,0],[0,0]],samples=[];
 for(const [fen,take,pawns,result] of positions){
   const [header,...lines]=api.ranked_variations(fen,[],depth,10000,1000000).split('\n');
   const row=lines.map(l=>l.split(' ')).find(v=>v[2]===take);
   assert(row && (header.startsWith(depth+' ')||lines[0].startsWith('mate 1 ')));
   counts[pawns-1][result/2]++;
   if(Math.sign(Number(row[1]))===result/2)found[pawns-1][result/2]++;
   else if(samples.length<8)samples.push({fen,take,pawns,result,line:row});
 }
 assert.deepEqual(counts,[[1024,1024],[1024,1024]]);
 console.error({depth,found});
 out.push({depth,counts,found,samples});
}
console.log(JSON.stringify(out,null,2));
