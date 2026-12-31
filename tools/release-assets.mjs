import { readFileSync, readdirSync, mkdirSync, rmSync, copyFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const forbidden = [
  /-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----/,
  /(?:sb_secret_|sk-(?:proj-|svcacct-)?|gh[pousr]_|github_pat_|xox[baprs]-)[a-zA-Z0-9_-]{16,}/,
  /(?:AKIA|ASIA)[A-Z0-9]{16}/,
  /postgres(?:ql)?:\/\/[^\s:/]+:[^\s@]+@/i,
  /(?:service_role_key|supabase_service_role|supabase_secret_key|openai_api_key|database_password|pgpassword|jwt_secret|client_secret|private_key)["']?\s*[:=]\s*["'`][^"'\s`]{8,}/i
];

export function inspect(name, data) {
  const content = data.toString('latin1');
  for (const pattern of forbidden) if (pattern.test(content)) throw Error('Secret pattern in '+name);
  for (const match of content.matchAll(/eyJ[\w-]+\.([\w-]+)\.[\w-]{12,}/g)) {
    let payload;
    try { payload = JSON.parse(Buffer.from(match[1],'base64url')); } catch { continue; }
    if (payload.role !== 'anon') throw Error('Non-public token in '+name);
  }
  for (const [key,value] of Object.entries(process.env)) {
    if (/(?:SECRET|PASSWORD|PRIVATE_KEY|ACCESS_TOKEN|SERVICE_ROLE_KEY|OPENAI_API_KEY|DATABASE_URL)$/i.test(key) &&
        value.length >= 12 && content.includes(value)) throw Error('Private environment value in '+name);
  }
}

const excluded = new Set(['node_modules','engine-core','tools','tests','test-artifacts','supabase',
  'database','db','docs','deploy','release-site','coverage','target','scripts','training','trainer']);
const ordinary = /\.(?:m?js|css|html|json|webmanifest|svg|png|webp|jpe?g|ico|woff2?|txt|xml|wasm|tsv|pgn|bin|map|gif|mp3|ogg|wav|webm|mp4)$/i;
const special = new Set(['_headers','_redirects','CNAME','.nojekyll','LICENSE','LICENSES.md','stockfish-source.tar.gz']);
const out = 'release-site';
export function stage() {
  rmSync(out,{force:true,recursive:true});
  const files = new Set();
  const refs = [];
  let wasm = 0;
  function visit(dir) {
    for (const entry of readdirSync(dir||'.',{withFileTypes:true})) {
      const path = join(dir,entry.name);
      if (entry.isDirectory()) {
        if (!entry.name.startsWith('.') && !excluded.has(entry.name)) visit(path);
        continue;
      }
      if (!special.has(path) && (!ordinary.test(path) || entry.name.startsWith('.') ||
          /^(package(-lock)?|tsconfig)\.json$|\.(?:test|spec)\.m?js$/.test(entry.name))) continue;
      if (!entry.isFile()) throw Error('Non-regular asset: '+path);
      const bytes = readFileSync(path);
      inspect(path, path.endsWith('.gz') ? gunzipSync(bytes) : bytes);
      if (path.startsWith('src/engine/') && path.endsWith('.wasm')) {
        if (!WebAssembly.validate(bytes)) throw Error('Invalid WebAssembly: '+path);
        wasm += gzipSync(bytes,{level:9}).length;
      }
      if (/\.html$/.test(path)) {
        const html = bytes.toString();
        const base = html.match(/<base\b[^>]*href=["']([^"']+)["']/i)?.[1];
        for (const m of html.matchAll(/<(?:script\b[^>]*?\bsrc|link\b(?=[^>]*\brel=["']stylesheet["'])[^>]*?\bhref)\s*=\s*["']([^"']+)["']/gi))
          refs.push([path,m[1],base]);
      }
      if (path.startsWith('src/') && /\.m?js$/.test(path)) {
        for (const m of bytes.toString().matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|new URL\(\s*)['"](\.\.?\/[^'"]+)['"]/g))
          refs.push([path,m[1]]);
      }
      files.add(path);
      mkdirSync(dirname(join(out,path)),{recursive:true});
      copyFileSync(path,join(out,path));
    }
  }
  visit('');
  for (const [from,target,base] of refs) {
    const url = new URL(target,new URL(base || '', 'https://gmacademy.app/'+from));
    if (url.origin !== 'https://gmacademy.app') continue;
    const path = decodeURIComponent(url.pathname.slice(1));
    // Dynamically selected engine files share a literal directory prefix.
    if (path.endsWith('/') ? ![...files].some(f => f.startsWith(path)) : !files.has(path))
      throw Error('Missing local asset '+target+' referenced by '+from);
  }
  for (const file of ['index.html','member220.html','academy-shell.html','sw.js','robots.txt','sitemap.xml',
      'assets/ground233.js','assets/ground233.css','assets/guest-auth291.js','src/engine/engineWorker.js',
      'assets/sf19/stockfish-19-lite-single.js','assets/sf19/stockfish-19-lite-single.wasm',
      'assets/sf19/stockfish-19-single.js','assets/sf19/stockfish-19-single.wasm',
      'src/engine/telemetry.js','src/engine/adminStats.js','src/engine/wasm/gma_engine_bg.wasm',
      'src/engine/wasm/gma_shared.wasm','src/engine/wasm/gma_engine.js']) {
    if (!files.has(file) || !statSync(join(out,file)).size) throw Error('Missing or empty '+file);
  }
  if (wasm === 0 || wasm >= 3000000) throw Error('GMA WASM size: '+wasm+' gzip bytes');
  const id = readFileSync('engine-core/weights/engine-id','utf8').trim();
  const network = 'engine-core/weights/gma-net-prod.nnue';
  if (id === 'gma-engine-v1.1-smp-tb' && !existsSync(network)) {
    const baseline = readFileSync('engine-core/net/gma-net-v1.nnue');
    if (!readFileSync(join(out,'src/engine/wasm/gma_engine_bg.wasm')).includes(baseline))
      throw Error('Missing baseline network in deployed WASM');
  } else {
    const net = readFileSync(network);
    const receipt = JSON.parse(readFileSync('engine-core/weights/release.json'));
    if (receipt.version !== id || receipt.decision !== 'sprt_h1' ||
        receipt.sha256 !== createHash('sha256').update(net).digest('hex') ||
        !readFileSync(join(out,'src/engine/wasm/gma_engine_bg.wasm')).includes(net))
      throw Error('Release receipt, WASM or production weights mismatch');
  }
  console.log(`${id} · ${wasm} compressed WASM bytes · ${files.size} assets · ${refs.length} references · no secret patterns`);
}
if (import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { stage(); }
  catch (error) { rmSync(out,{force:true,recursive:true}); throw error; }
}
