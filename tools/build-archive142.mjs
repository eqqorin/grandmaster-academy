// Build with Node 22, chessops 0.15.0 (ES modules, build-time only), curl and zstd.
// Adapted broadcast data is separate from application code and remains CC BY-SA 4.0.
import {Chess} from 'chessops/chess';
import {parseSan,makeSanAndPlay} from 'chessops/san';
import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync,rmSync,mkdtempSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const base='https://database.lichess.org/broadcast/';
const tmp=mkdtempSync(join(tmpdir(),'academy-archive-'));
const dest='assets/masters142';
// Append to the verified archive instead of renumbering existing game IDs.
const prior=JSON.parse(readFileSync(dest+'/index.json','utf8'));
const priorSources=JSON.parse(readFileSync(dest+'/sources.json','utf8'));
const target=120000,per=1000,{players,openings,events,rows}=prior,months=priorSources.months.slice();
assert.equal(prior.per,per);assert.equal(rows.length,102000);
const oldest=months.at(-1).file;
assert.equal(rows.length%per,0);
const scores=new Set(),indices=new Map();
const dir=tag=>join(tmp,tag);
const digest=content=>createHash('sha256').update(content).digest('hex');
const download=file=>execFileSync('curl',['-fsSL','--connect-timeout','15','--max-time','100','--retry','2',base+file,'-o',dir(file)]);
function index(table,v){
  if(!indices.has(table))indices.set(table,new Map());
  const idx=indices.get(table);
  if(!idx.has(v))idx.set(v,table.push(v)-1);
  return idx.get(v);
}
const title=/^(GM|IM|WGM)$/;
const clean=(v,k=120)=>String(v||'').trim().replace(/[\x00-\x1f]/g,' ').slice(0,k);
for(const table of [players,openings,events])
  indices.set(table,new Map(table.map((value,id)=>[value,id])));
let chunk=[],totalMoves=prior.totalMoves,top=prior.top;
for(let i=0;i<rows.length/per;i++){
  const batch=JSON.parse(readFileSync(dest+'/games-'+i+'.json','utf8'));
  assert.equal(batch.length,per);
  for(const [line] of batch)scores.add(line);
}
assert.equal(scores.size,rows.length);
function score(h,body){
  if(h.Variant&&h.Variant!=='Standard'||h.FEN||!h.White||!h.Black||!h.Event||!h.Date||!/^(1-0|0-1|1\/2-1\/2)$/.test(h.Result))return;
  if(!title.test(h.WhiteTitle)&&!title.test(h.BlackTitle))return;
  if(!/^\d{4}$/.test(h.WhiteElo)||!/^\d{4}$/.test(h.BlackElo)||Math.min(+h.WhiteElo,+h.BlackElo)<2000)return;
  if(!/^20\d\d\.\d\d\.\d\d$/.test(h.Date)||h.Date>'2026.11.30'||!/[A-E]\d\d/.test(h.ECO))return;
  const moves=body.replace(/\{[^}]*\}/g,' ').replace(/\b\d+\.+/g,' ').replace(/\$\d+|[!?]/g,'').trim().split(/\s+/);
  if(moves.pop()!==h.Result||moves.length<16||moves.length>380)return;
  const key=moves.join(' ');
  if(scores.has(key))return;
  const g=Chess.default(),line=[];
  try{
    for(const san of moves){
      if(!san||san.length>12||san==='--')return;
      const m=parseSan(g,san);
      if(!m)return;
      line.push(makeSanAndPlay(g,m));
    }
  }catch{return}
  const text=line.join(' ');
  if(scores.has(text))return;
  scores.add(text);
  const name=s=>index(players,clean(h[s],70));
  rows.push([name('White'),name('Black'),Number(h.Date.replaceAll('.','')),+h.WhiteElo,+h.BlackElo,
    h.Result==='1-0'?1:h.Result==='0-1'?-1:0,index(openings,clean(h.Opening||'Other opening')),
    h.ECO,index(events,clean(h.Event)),line.length]);
  chunk.push([text,clean(h.Round,18),clean(h.WhiteTitle,3),clean(h.BlackTitle,3)]);
  totalMoves+=line.length;
  if(h.WhiteTitle==='GM'||h.BlackTitle==='GM')top++;
  if(chunk.length===per){
    writeFileSync(dest+'/games-'+(rows.length/per-1)+'.json',JSON.stringify(chunk)+'\n');chunk=[];
  }
}
mkdirSync(dest,{recursive:true});
try{
  download('sha256sums.txt');
  const sums=readFileSync(dir('sha256sums.txt'),'utf8').trim().split(/\r?\n/).map(s=>s.split(/\s+/))
    .filter(([,f])=>/^lichess_db_broadcast_202[3456]-\d\d\.pgn\.zst$/.test(f)&&f<oldest)
    .sort((a,b)=>b[1].localeCompare(a[1]));
  for(const [sha,f] of sums){
    if(rows.length===target)break;
    const begin=rows.length;
    download(f);
    assert.equal(digest(readFileSync(dir(f))),sha);
    execFileSync('zstd',['-q','-d','-f',dir(f),'-o',dir('games.pgn')]);
    const games=readFileSync(dir('games.pgn'),'utf8').replaceAll('\r','').split(/\n+(?=\[Event ")/);
    for(const game of games){
      const n=game.indexOf('\n\n');if(n<0)continue;
      const h=Object.fromEntries([...game.slice(0,n).matchAll(/^\[(\w+) "(.*)"\]$/gm)].map(([,a,b])=>[a,b]));
      score(h,game.slice(n+2));
      if(rows.length===target)break;
    }
    months.push({file:f,sha256:sha,count:rows.length-begin});
    rmSync(dir(f));rmSync(dir('games.pgn'));
    console.log(f,rows.length-begin,'new,',rows.length,'total');
    assert.ok(rows.length>=begin);
  }
  assert.equal(scores.size,target);assert.equal(rows.length,target);assert.equal(chunk.length,0);
  const license='https://creativecommons.org/licenses/by-sa/4.0/';
  writeFileSync(dest+'/index.json',JSON.stringify({version:142,per,license,totalMoves,top,players,openings,events,rows})+'\n');
  writeFileSync(dest+'/sources.json',JSON.stringify({credit:'Lichess broadcast contributors and tournament organizers',source:base,license,
    changes:'Selected and deduplicated standard games, removed comments and identifiers, normalized move scores, and indexed player and event data. The adapted database is licensed under CC BY-SA 4.0.',months},null,2)+'\n');
  console.log('Legal moves',totalMoves,'with a GM',top,'players',players.length,'events',events.length);
}finally{rmSync(tmp,{recursive:true,force:true})}

