import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const [dir, arm, fens] = process.argv.slice(2);
const read = name => JSON.parse(readFileSync(new URL(name, import.meta.url)));
const path = resolve(dir, 'wasmcheck/wasm/gma_engine');
const wasm = await import(pathToFileURL(path + '.js'));
const bytes = readFileSync(path + '_bg.wasm');
await wasm.default({module_or_path: bytes});
const probe = (fen,n) => wasm.search_worker(fen, [], 64, 10000, n, 0, false, '', undefined, false, 0);
const positions = JSON.parse(readFileSync(fens));
const {keys} = read('keys.json');
const {rows,engine,nodes} = read(arm + '.json');
assert.equal(rows.length, keys.length);
assert.equal(keys.length, positions.length);
let matched = 0;
for (const [i, [used,depth,,line]] of rows.entries()){
    if (!keys[i].startsWith('03')) continue;
    const pv = line.split(' ');
    const v = probe(positions[i],nodes);
    assert.deepEqual([v.bestMove, v.nodes, v.depth, v.pv.slice(0,pv.length)], [pv[0], used, depth, pv], keys[i]);
    matched++;
}
assert.equal(matched,768);
const native=read(arm + '-cases.json');
assert.equal(native.engine,engine);
const item=native.rows.find(row=>row.reference==='Rf8');
const cases=[];
for(const line of item.lines.slice(-2)){
    const v=probe(item.fen,line.requested);
    assert.equal(line.choice,'Rf8');
    assert.deepEqual([v.bestMove,v.nodes,v.depth],['f4f8',line.used,line.depth]);
    cases.push({nodes:v.nodes,depth:v.depth,move:v.bestMove});
}
console.log(JSON.stringify({engine,wasm:createHash('sha256').update(bytes).digest('hex'),matched,cases},null,2));
