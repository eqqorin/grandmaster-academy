// Generate the private scanner from exactly the network and UCI implementation
// used on the public boards. No download or dependency installation at runtime.
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
const root=new URL('../../',import.meta.url);
const target=path=>new URL(path,import.meta.url);
const read=path=>readFile(new URL(path,root),'utf8');
const original=await read('fair-engine126.mjs');
const keep=original.indexOf('export async function analyze126');
if(keep<0)throw Error('Missing server boundary');
await writeFile(target('engine.mjs'),original.slice(0,keep)+'export {engineId,sample,exchange,initialize133,compare};\n');
await mkdir(target('assets/'),{recursive:true});
await copyFile(new URL('assets/chess.mjs',root),target('assets/chess.mjs'));
const net=await readFile(new URL('src/engine/wasm/gma_engine_bg.wasm',root));
const glue=await read('src/engine/wasm/gma_engine.js');
const snippets=[...glue.matchAll(/from '(\.\/snippets\/[^']+\.js)'/g)];
await writeFile(target('assets/gma_engine.mjs'),glue.replace('../sharedTable.js','./sharedTable.mjs').replace(/\.\/snippets\/[^']+\/(inline\d+).js/g,'./$1.mjs'));
for(const [,file] of snippets)await writeFile(target('assets/'+file.split('/').at(-1).replace('.js','.mjs')),await read('src/engine/wasm/'+file));
await writeFile(target('assets/sharedTable.mjs'),await read('src/engine/sharedTable.js'));
await writeFile(target('crownforge.mjs'),(await read('src/engine/uci.js'))
  .replace('../../assets/chess.mjs','./assets/chess.mjs').replace('./wasm/gma_engine.js','./assets/gma_engine.mjs')+
  `
import {initSync,nnue_loaded} from './assets/gma_engine.mjs';
initSync({module:Uint8Array.from(atob('${net.toString('base64')}'),c=>c.charCodeAt(0))});
if (!nnue_loaded()) throw Error('Missing practice network');
export function makeWorker(){
  let closed=false;
  const run=protocol(data=>{if(!closed) worker.onmessage?.({data});});
  const worker={
    postMessage(command){queueMicrotask(()=>{
      if (closed) return;
      try {run(command);} catch(error){worker.onerror?.(error);}
    });},
    terminate(){closed=true;}
  };
  return worker;
}
`);
