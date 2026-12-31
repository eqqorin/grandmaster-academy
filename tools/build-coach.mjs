// Embed our own WASM and its glue so the CLI bundles one self-contained
// ES module. No runtime URL, filesystem permissions or third-party engine.
import {resolve} from 'node:path';
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const bytes = readFileSync('src/engine/wasm/gma_engine_bg.wasm');
await build({
  stdin: {resolveDir:resolve('tools'),contents:`
    import { initSync, explain_position } from '../src/engine/wasm/gma_engine.js';
    initSync({module:Uint8Array.from(atob('${bytes.toString('base64')}'), c=>c.charCodeAt(0))});
    export {explain_position};
    export const version = 'coach-1-${createHash('sha256').update(bytes).digest('hex')}';
  `},
  bundle:true, format:'esm', platform:'neutral', target:'es2022',
  outfile:'supabase/functions/ai-chess-coach/engine.mjs'
});
