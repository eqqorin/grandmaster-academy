// Compare two WASM modules in one process, alternating which runs first.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const engines=[], sha256=[], sizes=[];
for (const dir of process.argv.slice(2)) {
  const bytes=readFileSync(resolve(dir,'gma_engine_bg.wasm'));
  const wasm=await import(pathToFileURL(resolve(dir,'gma_engine.js')));
  await wasm.default({module_or_path:bytes});
  assert(wasm.nnue_loaded());
  sizes.push(bytes.length);
  sha256.push(createHash('sha256').update(bytes).digest('hex'));
  engines.push(wasm);
}
assert.equal(new Set(sha256).size,2);
assert.equal(engines.length,2);
const puzzles=JSON.parse(readFileSync(new URL('../../../assets/problems.json',import.meta.url)));
const seen=new Set(), cpu=[[],[]], ratios=[];
let hits=0, total=0;
const nodes=10000;
function run(wasm,fen) {
  const start=process.cpuUsage();
  const v=wasm.search_worker(fen,[],64,30000,nodes,0,false,'',undefined,false,0);
  const {user,system}=process.cpuUsage(start);
  return [user+system,v];
}
for (const wasm of engines) for (const puzzle of puzzles.slice(0,16)) run(wasm,puzzle[1]);
for (const [,fen,solution,,theme] of puzzles) {
  if (theme==='mateIn1'||seen.has(fen)) continue;
  seen.add(fen);
  const first=seen.size%2, versions=[];
  for (const side of [first,1-first]) {
    const [us,v]=run(engines[side],fen);
    assert(us>0);
    cpu[side].push(us);
    versions[side]=[v.bestMove,v.scoreCp,v.mateIn,v.depth,v.nodes,v.pv];
  }
  assert.deepEqual(...versions,fen);
  hits+=Number(versions[0][0]===solution[0]);
  total+=versions[0][4];
  ratios.push(cpu[0].at(-1)/cpu[1].at(-1));
}
assert.equal(seen.size,1279);
const median=list=>[...list].sort((a,b)=>a-b)[Math.floor(list.length/2)];
const cpuUs=cpu.map(v=>v.reduce((a,b)=>a+b,0));
console.log(JSON.stringify({sha256,sizes,nodes,positions:seen.size,hits,total,
  medianCPUus:cpu.map(median),cpuUs,medianPairedRatio:median(ratios),
  combinedNps:cpuUs.map(v=>Math.round(total*1e6/v))},null,2));
