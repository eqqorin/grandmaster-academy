import { readFileSync, writeFileSync } from 'node:fs';
const file = path => new URL(path,import.meta.url);
const id = readFileSync(file('../weights/engine-id'),'utf8').trim();
if (!/^gma-engine-v\d{1,2}\.\d{1,2}-(?:nnue|smp-tb)$/.test(id)) throw Error('Bad engine ID');
writeFileSync(file('../../src/engine/release.js'), `// Generated from engine-core/weights/engine-id\nexport const GMA = '${id}';\n`);
