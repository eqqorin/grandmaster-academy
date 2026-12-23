import {Chess} from './assets/chess.mjs';
import {reviewRows} from './analytics142.js';

const start=new Chess().fen(),uci=/^[a-h][1-8][a-h][1-8][qrbn]?$/;
const families=[
  ['1','Italian Game','e2e4 e7e5 g1f3 b8c6 f1c4'],
  ['2','Ruy Lopez','e2e4 e7e5 g1f3 b8c6 f1b5'],
  ['3','Open Sicilian','e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4'],
  ['3','Open Sicilian','e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4'],
  ['3','Open Sicilian','e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4'],
  ['4','French Defense','e2e4 e7e6'],
  ['5','Queen’s Gambit','d2d4 d7d5 c2c4'],
  ['6','King’s Indian Defense','d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6'],
  ['7','Caro-Kann Defense','e2e4 c7c6'],
  ['8','Scotch Game','e2e4 e7e5 g1f3 b8c6 d2d4'],
  ['9','London System','d2d4 d7d5 g1f3 g8f6 c1f4'],
  ['9','London System','d2d4 g8f6 c1f4'],
  ['9','London System','d2d4 d7d5 c1f4'],
  ['10','English Opening','c2c4']
].map(([id,title,line])=>({id,title,line:line.split(' ')}));
function identify(record){
  if(record.start!==start)return null;
  const moves=record.moves.trim().split(/\s+/);
  if(moves.length>600||moves.some(m=>!uci.test(m)))return null;
  let verifiedDecisions=0;
  try{
    const g=new Chess();
    for(const move of moves.slice(0,24)){
      if(g.isGameOver())return null;
      const played=g.move(move);
      if(played.lan!==move)return null;
      if(played.color===record.side)verifiedDecisions++;
    }
  }catch{return null;}
  // Most specific confirmed move prefix wins. This describes exact model
  // opening families, not inferred style or full transposition coverage.
  const family=families.filter(f=>f.line.length<=moves.length&&f.line.every((m,i)=>m===moves[i]))
    .sort((a,b)=>b.line.length-a.line.length)[0];
  return family?{...family,verifiedDecisions}:null;
}
export function openingCoachPlan(records=[],today=Math.floor(Date.now()/86400000)){
  const groups=new Map();
  for(const {r} of reviewRows(records,today).filter(({r})=>r.day>=today-89).slice(0,40)){
    const f=identify(r);
    if(!f)continue;
    const key=r.side+':'+f.id;
    let group=groups.get(key);
    if(!group){group={...f,side:r.side,games:0,decisions:0,weighted:0};groups.set(key,group);}
    group.games++;
    const phase=r.opening;
    if(Number.isSafeInteger(phase?.n)&&phase.n>0&&phase.n<=r.all.n&&phase.n<=f.verifiedDecisions&&Number.isFinite(phase.score)&&phase.score>=0&&phase.score<=100){
      group.decisions+=phase.n;group.weighted+=phase.n*phase.score;
    }
  }
  const ranked=[...groups.values()].sort((a,b)=>b.games-a.games||b.decisions-a.decisions||a.id.localeCompare(b.id)||a.side.localeCompare(b.side));
  const lines=[];
  const color=s=>s==='w'?'White':'Black';
  for(const side of ['w','b']){
    const g=ranked.find(x=>x.side===side);
    if(!g){lines.push('As '+color(side)+': no recognized reviewed opening in the sampled games from the last 90 days.');continue;}
    const n=g.games;
    const metric=g.decisions>=10&&n>=2?' · '+Math.round(10*g.weighted/g.decisions)/10+'% opening move accuracy over '+g.decisions+' decisions':' · limited evidence';
    lines.push('As '+color(side)+': '+g.title+' in '+n+' reviewed game'+(n===1?'':'s')+metric+'.');
  }
  const chosen=ranked[0],title=chosen?.title||'Italian Game',side=chosen?.side||'w';
  const lesson='opening-'+(chosen?.id||'1')+(side==='w'?'-a':'-b');
  lines.push(chosen?'Practice '+title+' as '+color(side)+' first because it is your most represented recognized opening/side in the sample.':'Start with the Italian Game as White; review more games to personalize your repertoire.');
  lines.push('This is a model-line practice suggestion based on sampled, reviewed opening prefixes, not a measured opening weakness or playing-style diagnosis.');
  return {lesson,title,side,text:lines.join(' ')};
}
