import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Chess} from '../../../assets/chess.mjs';

// A mailbox implementation of the proposed evaluation term, independent of
// the Rust bitboards. Scores are from White's perspective throughout.
function adjustment(fen) {
  const cells=fen.split(' ')[0].replace(/\d/g,d=>' '.repeat(Number(d))).split('/').reverse().join('');
  const weight={b:1,n:1,r:2,q:4};
  const phase=Math.min(24,[...cells].reduce((n,c)=>n+(weight[c.toLowerCase()]??0),0));
  function side(white) {
    const step=white ? 8:-8, us=white?'P':'p', them=white?'p':'P';
    const king=cells.indexOf(white?'k':'K');
    const passers=[];
    for(let i=0;i<64;i++){
      if(cells[i]!==us) continue;
      let passed=true;
      for(let j=i+step;j>=0&&j<64;j+=step){
        if([us,them].includes(cells[j]) || (j%8>0&&cells[j-1]===them) ||
          (j%8<7&&cells[j+1]===them)) passed=false;
      }
      if(passed) passers.push(i);
    }
    function lane(s){
      let cp=4+7*((white ? s>>3:7-(s>>3))-1);
      for(let j=s-step;j>=0&&j<64;j-=step) {
        if(cells[j]===' ') continue;
        if(cells[j]===(white?'R':'r')) cp+=14;
        if(cells[j]===(white?'r':'R')) cp-=9;
        break;
      }
      for(let j=s+step;j>=0&&j<64;j+=step) {
        if(cells[j]!==' ') return Math.trunc(cp/(j===s+step?4:2));
      }
      return cp;
    }
    let best=0;
    for(const a of passers) for(const b of passers) {
      if(a>=b || Math.abs(a%8-b%8)!==1 || (b>>3)-(a>>3)>2) continue;
      const distance=Math.min(Math.abs(king%8-a%8),Math.abs(king%8-b%8));
      const far=Math.min(4,Math.max(0,distance-1));
      let cp=lane(a)+lane(b);
      if((b>>3)-(a>>3)===2) cp=Math.trunc(cp*3/4);
      if(a+step===king || b+step===king) cp=Math.trunc(cp/2);
      best=Math.max(best,cp+Math.trunc(cp*far/10));
    }
    return Math.min(110,best);
  }
  return Math.trunc((side(true)-side(false))*Math.min(14,24-phase)/14)||0;
}

function selectCases(Chess,archives) {
  const seen=new Set(), movesSeen=new Set(), cases=[], diagnostic=[], sources=[];
  for(const [name,pgn] of archives){
    const games=pgn.trim().split(/\n\s*\n(?=\[Event )/g);
    let kept=0;
    for(const [ordinal,source] of games.entries()){
      const game=new Chess();
      game.loadPgn(source);
      const h=game.getHeaders();
      if(!(h.White.startsWith('gma-engine-') || h.Black.startsWith('gma-engine-')) ||
         h.Result==='*' || !['1-0','0-1','1/2-1/2'].includes(h.Result)) throw Error('Invalid record');
      if(name.startsWith('threats/')){
        if(h.Round==='52' && h.White.startsWith('gma-engine-')) {
          const turns=game.history({verbose:true});
          for(const ply of [41,49,50,52,54,56,58,60,62,64,66,68]){
            const fen=turns[ply-1].after;
            diagnostic.push({ply,fen,delta:adjustment(fen)});
          }
        }
        continue;
      }
      const path=game.history().join(' ');
      if(movesSeen.has(path)) continue;
      movesSeen.add(path);
      for(const [i,m] of game.history({verbose:true}).entries()){
        if(i<16) continue;
        const fen=m.before, id=fen.split(' ')[0];
        if(seen.has(id)|| !/[nbrqNBRQ]/.test(id)) continue;
        const delta=adjustment(fen);
        if(delta===0) continue;
        const b=new Chess(fen);
        if(b.isCheck() || b._moves().length<2) continue;
        cases.push({name,ordinal:ordinal+1,round:h.Round,ply:i+1,fen,delta});
        seen.add(id);
        kept++;
        break;
      }
    }
    sources.push({name,games:games.length,kept});
  }
  return {sources,distinctGames:movesSeen.size,cases,diagnostic};
}

const expected=JSON.parse(readFileSync(new URL('selection.json',import.meta.url),'utf8'));
const files=expected.sources.map(({name})=>[name,readFileSync(new URL('../'+name,import.meta.url),'utf8')]);
const found=selectCases(Chess,files);
found.sha256=Object.fromEntries(files.map(([name,f])=>[name,createHash('sha256').update(f).digest('hex')]));
assert.deepStrictEqual(found,expected);
for(const {fen,delta} of found.cases) {
  const [b,c]=fen.split(' ');
  const mirror=b.split('/').reverse().join('/').replace(/[a-zA-Z]/g,x=>x===x.toUpperCase()?x.toLowerCase():x.toUpperCase());
  assert.equal(adjustment(mirror+' '+(c==='w'?'b':'w')+' - -'),-delta);
  assert.equal(adjustment(b.split('/').map(row=>[...row].reverse().join('')).join('/')+' '+c+' - -'),delta);
}
for(const {fen,delta} of [...found.cases,...found.diagnostic]) console.log(fen+'|'+delta);
