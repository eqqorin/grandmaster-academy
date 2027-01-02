// Run from the repository root with Node. If supplied, the argument is a
// directory of native 1.bin, 2.bin and 3.bin files and per-piece JSON totals.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {Chess} from '../../../assets/chess.mjs';
import {solveShard, sweep, checkSample} from './compose.mjs';

const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
const native=read('native.json'), expected=read('audit.json');
const groups=[], sample=[];
for (let k=1;k<=3;k++) {
  const directory=process.argv[2];
  const raw=directory && readFileSync(join(directory,k+'.bin'));
  if (directory) assert.deepStrictEqual(
    JSON.parse(readFileSync(join(directory,k+'.json'),'utf8')),native[k-1]);
  let cursor=0;
  const check=x=>{if (raw[cursor++]!==x) throw Error('Record mismatch for piece '+k+' at byte '+(cursor-1));};
  const runner=raw ? (kind,g,send)=>solveShard(kind,g,(a,b,c,d,e,f,key,n)=>{
    check(a);check(b);check(c);check(d);check(e);check(f);check(key);check(n);
    send(a,b,c,d,e,f,key,n);
  }):solveShard;
  for(let g=0;g<3;g++) {
    const {sample:rows,...info}=sweep(runner,k,g);
    assert.deepStrictEqual(info.totals,native[k-1][g]);
    groups.push(info);
    sample.push(...rows);
  }
  if(raw) assert.equal(cursor,raw.length);
}
const totals=groups.reduce((a,r)=>a.map((n,i)=>n+r.totals[i]),[0,0,0]);
const audit={groups,totals,sample:checkSample(Chess,sample)};
assert.deepStrictEqual(audit,expected);
console.error(JSON.stringify(audit));
console.log(JSON.stringify(sample));
