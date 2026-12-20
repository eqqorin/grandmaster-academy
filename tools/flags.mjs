// Input is the unpacked country-flag-icons 1.6.20 package, MIT.
// Regenerate with node tools/flags.mjs /path/to/package
import { readFileSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const dir=process.argv[2];
const pkg=JSON.parse(readFileSync(join(dir,'package.json')));
assert.equal(pkg.name,'country-flag-icons');
assert.equal(pkg.version,'1.6.20');
assert.equal(pkg.license,'MIT');
const codes=readFileSync('gallery.js','utf8').match(/const codes = "([A-Z ]+)"/)[1].split(" ");
const symbols = codes.map(code=>{
  assert.match(code,/^[A-Z]{2}$/);
  const raw=readFileSync(join(dir,'3x2',code+'.svg'),'utf8').trim();
  const [,view,paths]=raw.match(/^<svg [^>]*viewBox="([.\d ]+)"[^>]*>([\s\S]*)<\/svg>$/);
  assert.doesNotMatch(paths,/<(?!\/?(?:path|g|ellipse|circle)\b)|url\(|\son\w+\s*=|href\s*=/i);
  return '<symbol id="'+code+'" viewBox="'+view+'">'+paths+'</symbol>';
});
writeFileSync('assets/flags80.svg','<svg xmlns="http://www.w3.org/2000/svg">\n'+symbols.join('\n')+'\n</svg>\n');
writeFileSync('assets/flags-LICENSE.txt',readFileSync(join(dir,'LICENSE'),'utf8').replace(/\r/g,'').trimEnd()+'\n');
console.log(symbols.length,'local flags');
