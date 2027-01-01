// Compact storage must preserve the old answers before any speed claims.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const bank=JSON.parse(readFileSync(new URL('../../../assets/problems.json',import.meta.url)));
const cases=bank.filter(p=>p[4]!=='mateIn1'&&p[1].split(' ')[0].match(/[a-z]/gi).length>=18).slice(0,48);
const models=[];
for (const dir of process.argv.slice(2)) {
 const api=await import(pathToFileURL(resolve(dir,'gma_engine.js')));
 const bytes=readFileSync(resolve(dir,'gma_engine_bg.wasm'));
 api.initSync({module:bytes});
 models.push({api,hash:createHash('sha256').update(bytes).digest('hex')});
}
assert.equal(models.length,2);
const changes=[];
for(const [key,fen,target] of cases){
 const scores=models.map(({api})=>{
   const {bestMove,depth,scoreCp,mateIn,pv,nodes}=api.search_worker(fen,[],64,10000,12000,0,false,'',undefined,false,0);
   return {bestMove,depth,scoreCp,mateIn,pv,nodes};
 });
 if(JSON.stringify(scores[0])!==JSON.stringify(scores[1]))changes.push({key,fen,target:target[0],scores});
}
console.log(JSON.stringify({hashes:models.map(m=>m.hash),positions:cases.length,changed:changes.length,
 changed_move:changes.filter(c=>c.scores[0].bestMove!==c.scores[1].bestMove).length,changes},null,2));
