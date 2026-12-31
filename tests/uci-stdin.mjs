// The browser worker command loop with a Node stdin transport for CI.
import {createInterface} from 'node:readline';
import {readFileSync} from 'node:fs';
import {initSync,nnue_loaded} from '../src/engine/wasm/gma_engine.js';
import {protocol} from '../src/engine/uci.js';
initSync({module:readFileSync(new URL('../src/engine/wasm/gma_engine_bg.wasm',import.meta.url))});
if (!nnue_loaded()) throw Error('Missing network');
createInterface({input:process.stdin}).on('line',protocol(line=>console.log(line)));
