// Run once from the repository root after installing chessops 0.15.0.
// Derived from assets/masters142. See LICENSES.md for CC BY-SA 4.0 attribution.
import {Chess} from 'chessops/chess';
import {parseSan} from 'chessops/san';
import {makeFen} from 'chessops/fen';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {positionKey,part,shards,stride,lookup} from '../position-key143.js';
const path='assets/positions143',buffers=Array.from({length:shards},()=>Buffer.alloc(1500000));
const sizes=new Uint32Array(shards);
const input=name=>JSON.parse(readFileSync('assets/masters142/'+name+'.json','utf8'));
const {rows,per,totalMoves}=input('index');
const promotions={knight:1,bishop:2,rook:3,queen:4};
let id=0,moves=0,positions=0;
for(let batch=0;batch<rows.length/per;batch++){
  for(const [line] of input('games-'+batch)){
    const g=Chess.default(),seen=new Set();
    const record=code=>{
      const fen=makeFen(g.toSetup(),{epd:true}).split(' ',4).join(' ');
      if(seen.has(fen))return;
      seen.add(fen);
      const key=positionKey(fen),i=part(key),n=sizes[i];
      if(n+stride>buffers[i].length)buffers[i]=Buffer.concat([buffers[i],Buffer.alloc(750000)]);
      const buf=buffers[i];
      buf.writeUInt32LE(key[0],n);buf.writeUInt32LE(key[1],n+4);
      buf.writeUInt32LE((id|(code<<17))>>>0,n+8);
      sizes[i]+=stride;positions++;
    };
    for(const san of line.split(' ')){
      const m=parseSan(g,san);
      if(!m)throw Error('Bad game '+id+' at '+san);
      const to=san.startsWith('O-O-O')?m.from-2:san.startsWith('O-O')?m.from+2:m.to;
      record(m.from|(to<<6)|((promotions[m.promotion]||0)<<12));
      g.play(m);moves++;
    }
    record(0);
    id++;
  }
  if(!(batch%20))console.log(id,moves,positions);
}
assert.equal(id,rows.length);assert.ok(id<=(1<<17));assert.equal(moves,totalMoves);
const key=positionKey(makeFen(Chess.default().toSetup(),{epd:true}));
const start=lookup(buffers[part(key)].buffer.slice(0,sizes[part(key)]),key);
assert.equal(start.length,id);assert.equal(new Set(start.map(r=>r.id)).size,id);
assert(start.filter(r=>r.move==='e2e4').length>20000);
mkdirSync(path,{recursive:true});
for(let i=0;i<shards;i++)writeFileSync(path+'/'+i+'.bin',buffers[i].subarray(0,sizes[i]));
writeFileSync(path+'/manifest.json',JSON.stringify({version:143,source:'../masters142/sources.json',license:'CC BY-SA 4.0',games:id,moves,positions,sizes:[...sizes]})+'\n');
console.log('Indexed',id,'games',moves,'plies',positions,'distinct game/position pairs',positions*stride,'bytes');
