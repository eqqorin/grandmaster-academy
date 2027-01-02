// Standalone Node harness for the actual web modules, with independent PGN-less input.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const inflate=name=>gunzipSync(readFileSync(new URL(name+'.gz',import.meta.url)));
const raw=inflate('keys.txt');
const cases=raw.toString('utf8').trim().split('\n').map(line=>line.split('|'));
const dir=process.argv[2],label=process.argv[3];
assert(['control','trial'].includes(label));
const bytes=readFileSync(resolve(dir,'gma_engine_bg.wasm'));
const api=await import(pathToFileURL(resolve(dir,'gma_engine.js')));
api.initSync({module:bytes});
assert(api.nnue_loaded());
const start='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const kiwi='r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
assert.equal(api.perft_bench(start,4),197281n);
assert.equal(api.perft_bench(kiwi,4),4085603n);
const searches=JSON.parse(inflate(label+'.json'));
assert.equal(sha(raw),searches.input);
assert.equal(cases.length,searches.rows.length);
assert.deepEqual(searches.limits,[256,1024,10000]);
let checked=0;
for (const [i,[key,,fen]] of cases.entries()) {
  const [n,rows]=searches.rows[i];
  assert.equal(+key,n);
  assert.equal(rows.length,3);
  for (const [j,nodes] of searches.limits.entries()) {
    const result=api.search_worker(fen,[],64,10000,nodes,0,false,'',undefined,false,0);
    assert.equal(result.bestMove,result.pv[0]);
    assert.deepEqual([result.nodes,result.depth,result.mateIn,result.pv.join(' ')],rows[j],key+' '+nodes);
    checked++;
  }
  if ((i+1)%1000===0) console.error(label,i+1);
}
console.log(JSON.stringify({label,wasm:sha(bytes),bytes:bytes.length,native:searches.binary,keys:sha(raw),
                           start:197281,kiwipete:4085603,positions:cases.length,checked},null,2));
