// Local checks for the public shell. No service worker or network required.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {sheets} from "../styles122.mjs";
const root=new URL("../",import.meta.url);
const source=file=>readFileSync(new URL(file,root),"utf8");
const worker=source("sw.js");
const cache=JSON.parse(worker.match(/const files = (\[[\s\S]*?\]);/)[1].replace(/,\s*\]$/,"]"));
const paths=new Set(cache.map(file=>new URL(file,root).href));
test("Main styles are current and keep the original cascade order",()=>{
  const bundles=sheets();
  for(const [name,css] of bundles)
    assert.equal(source(name)===css,true,"Rebuild "+name+" with node styles122.mjs");
  const refs=[...source("index.html").matchAll(/<link rel="stylesheet" href="([^"?]+)/g)];
  assert.deepEqual(refs.map(m=>m[1]),bundles.map(([name])=>name));
});
test("All shell assets exist and browser entries and imports use the cached URLs",()=>{
  assert.equal(cache.length,paths.size);
  const publicFiles=new Set();
  for(const file of cache){
    const url=new URL(file,root);
    assert.ok(url.href.startsWith(root.href) && existsSync(url),file);
    assert.ok(!publicFiles.has(url.pathname),"Multiple versions of "+file);
    publicFiles.add(url.pathname);
    if(file==="puzzle/")url.pathname+="index.html";
    if(!/\.(?:js|mjs|html)$/.test(url.pathname)||file.startsWith("assets/"))continue;
    const text=source(url);
    const pattern=url.pathname.endsWith(".html")
      ? /<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+\.(?:m?js|css)(?:\?[^"]*)?)"/g
      : /(?:\bfrom\s*|\bimport\s*\(?\s*)["'](\.\.?\/[^"']+\.m?js(?:\?[^"']*)?)["']/g;
    for(const [,ref] of text.matchAll(pattern))
      assert.ok(paths.has(new URL(ref,url).href),file+" imports uncached "+ref);
  }
});
