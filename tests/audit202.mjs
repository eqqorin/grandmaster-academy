import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const files=execFileSync('git',['ls-files','-z'],{encoding:'utf8',maxBuffer:32*1024*1024}).split('\0').filter(Boolean);
const names=new Set(files), failures=[],external=new Set(),types={};
let lines=0, text=0, links=0, bytes=0, scripts=0;
const source=f=>fs.readFileSync(f,'utf8');
const targets=new Map();
function check(from,url){
  if(!url||/^(data:|mailto:|tel:|blob:)/i.test(url))return;
  const parsed=new URL(url,new URL(from,'https://gmacademy.app/'));
  if(parsed.origin!=='https://gmacademy.app'){external.add(parsed.origin);return}
  let name=decodeURIComponent(parsed.pathname.slice(1));
  if(!name||name.endsWith('/'))name+='index.html';
  links++;
  if(!names.has(name)){
    // The fair-play build produces the worker adapter and bundled engine.
    if(from.startsWith('supabase/worker129/')&&/^supabase\/worker129\/(?:engine|crownforge|assets\/gma_engine)\.mjs$/.test(name)&&existsSync(name))return;
    failures.push(from+' -> '+name);
  }
  else if(parsed.hash&&name.endsWith('.html')){
    if(!targets.has(name))targets.set(name,new Set([...source(name).matchAll(/\bid=["']([^"']+)["']/g)].map(m=>m[1])));
    if(!targets.get(name).has(decodeURIComponent(parsed.hash.slice(1))))failures.push(from+' -> '+name+parsed.hash);
  }
}
for(const file of files){
  const ext=path.extname(file).toLowerCase();
  types[ext]=(types[ext]||0)+1;
  const data=fs.readFileSync(file);
  bytes+=data.length;
  if(data.subarray(0,8000).includes(0))continue;
  text++;
  const s=data.toString('utf8');
  let n=0;
  for(const line of s.split('\n')){
    n++;
    if(/^(?:<<<<<<< |>>>>>>> )/.test(line))failures.push(file+' conflict at line '+n);
  }
  lines+=n;
  if(['.js','.mjs','.cjs'].includes(ext)){
    scripts++;
    try{execFileSync(process.execPath,['--check',file],{stdio:'pipe'})}catch{failures.push('Syntax '+file)}
    if(!file.startsWith('tests/'))for(const [,u] of s.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\bimportScripts\(\s*)["'](\.{1,2}\/[^"'\n]+)["']/g))check(file,u);
  }
  if(ext==='.json'||ext==='.webmanifest'){
    try{const j=JSON.parse(s);if(ext==='.webmanifest')for(const item of j.icons||[])check(file,item.src)}catch{failures.push('JSON '+file)}
  }
  if(ext==='.html'){
    console.log('HTML202',file);
    const base=s.match(/<base\s+href=["']([^"']+)["']/i)?.[1]||file;
    for(const [,url] of s.matchAll(/\s(?:src|href|poster)=["']([^"']+)["']/gi))check(base,url);
    for(const [tag] of s.matchAll(/<img\b[^>]*>/gi)){
      const src=tag.match(/\ssrc\s*=\s*["']([^"']*)["']/i)?.[1]?.trim();
      if(!src || new URL(src,new URL(base,'https://gmacademy.app/')).pathname.endsWith('/'))
        failures.push(file+' invalid image: '+tag);
    }
    const seen=new Set();
    for(const [,id] of s.matchAll(/\sid=["']([^"']+)["']/g)){
      if(seen.has(id))failures.push(file+' duplicate ID '+id);seen.add(id);
    }
  }
  if(ext==='.css')for(const [,url] of s.matchAll(/url\(\s*["']?([^)'"\s]+)["']?\s*\)/g))if(!url.startsWith('#'))check(file,url);
}
console.log('AUDIT202',JSON.stringify({files:files.length,text,lines,bytes,scripts,links,external:[...external],types}));
console.log('TESTS202',files.filter(f=>f.startsWith('tests/')&&/push|worker|notice|notification|account|admin|privacy|audio|sound|link|support|age|terms|profile/.test(f)).join(' '));
console.log('ISSUES202',JSON.stringify(failures.slice(0,80)));
assert.equal(failures.length,0);
