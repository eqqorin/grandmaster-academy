import {Chess} from './assets/chess.mjs';
import {legalPosition} from './engine140.js';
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
// Compare exact legal positions, not a guessed ECO code. Ignore move
// counters but retain side-to-move, castling, and legal en passant rights.
const keyOf=fen=>fen.split(' ').slice(0,4).join(' ');
const byPosition=new Map();
for(const family of families){
  const g=new Chess();
  for(const move of family.line)g.move(move);
  const key=keyOf(g.fen()),hits=byPosition.get(key)||[];
  hits.push(family);byPosition.set(key,hits);
}
function identify(record){
  if(record.start!==start)return null;
  const moves=record.moves.trim().split(/\s+/);
  if(moves.length>600||moves.some(m=>!uci.test(m)))return null;
  let verifiedDecisions=0;
  const history=[],hits=[];
  try{
    const g=new Chess();
    for(const move of moves.slice(0,24)){
      if(g.isGameOver())return null;
      const before=g.fen(),played=g.move(move);
      if(played.lan!==move)return null;
      if(played.color===record.side)verifiedDecisions++;
      const after=g.fen(),ply=history.length+1;
      history.push({before,after,uci:played.lan,san:played.san,color:played.color});
      for(const family of byPosition.get(keyOf(after))||[]){
        // A family can be reached through a different move order. Limit
        // matching to the opening, not a late repeated position.
        if(ply<=Math.min(16,family.line.length+4))hits.push({family,ply});
      }
    }
  }catch{return null;}
  const best=hits.sort((a,b)=>b.family.line.length-a.family.line.length||a.ply-b.ply||a.family.id.localeCompare(b.family.id))[0];
  if(!best)return null;
  const {family,ply}=best;
  const transposed=!(ply===family.line.length&&family.line.every((m,i)=>m===moves[i]));
  // One first opponent reply per game, counted only against an identical
  // position. A frequency is not an engine judgment or a rating weakness.
  const reply=history.slice(ply).find(m=>m.color!==record.side)||null;
  return {...family,verifiedDecisions,transposed,reply};
}
export function openingCoachPlan(records=[],today=Math.floor(Date.now()/86400000)){
  const groups=new Map();
  for(const {r} of reviewRows(records,today).filter(({r})=>r.day>=today-89).slice(0,40)){
    const f=identify(r);
    if(!f)continue;
    const key=r.side+':'+f.id;
    let group=groups.get(key);
    if(!group){group={...f,side:r.side,games:0,decisions:0,weighted:0,transpositions:0,replies:new Map()};groups.set(key,group);}
    group.games++;
    if(f.transposed)group.transpositions++;
    if(f.reply){
      const key=keyOf(f.reply.before),position=group.replies.get(key)||{total:0,moves:new Map()};
      position.total++;
      const move=position.moves.get(f.reply.uci)||{...f.reply,count:0};
      move.count++;position.moves.set(f.reply.uci,move);group.replies.set(key,position);
    }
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
  const reply=chosen?[...chosen.replies.values()].flatMap(p=>[...p.moves.values()].map(m=>({...m,total:p.total})))
    .filter(m=>m.count>=2).sort((a,b)=>b.count-a.count||b.total-a.total||a.uci.localeCompare(b.uci)||a.before.localeCompare(b.before))[0]||null:null;
  if(chosen?.transpositions)lines.push(chosen.transpositions+' of these reviewed games reached the model position by a different move order.');
  if(reply)lines.push('Repeated opponent reply: '+reply.san+' in '+reply.count+' of '+reply.total+' reviewed games that reached the same position. Explore the position after this reply.');
  lines.push('This is a model-line practice suggestion based on sampled, verified opening positions, not a measured opening weakness or playing-style diagnosis.');
  return {lesson,title,side,text:lines.join(' '),reply:reply?{fen:reply.after,uci:reply.uci,san:reply.san,count:reply.count,total:reply.total}:null};
}

// Only offer sparring after a verified repeated opponent reply, with the
// player's side to move. Never turn a sparse sample into a rating estimate.
export function openingSparringContext(plan){
  const reply=plan?.reply;
  if(!reply||!Number.isInteger(reply.count)||reply.count<2||!Number.isInteger(reply.total)||reply.total<reply.count||!['w','b'].includes(plan.side))return null;
  try{
    const pos=legalPosition(reply.fen);
    if(pos.turn()!==plan.side||pos.isGameOver())return null;
    return {fen:pos.fen(),side:plan.side,san:reply.san,title:plan.title+' · after '+reply.san};
  }catch{return null;}
}
