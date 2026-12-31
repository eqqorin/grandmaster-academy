import {books} from './books.js?v=65';
import { Chess } from './assets/chess.mjs';
import { chapter, append, legal } from './studio-tree140.js';

// Views of synced review cards, never additional copies of a player's games.
// Preserve the engine's line apart from the played move so a quiz has one answer.
let sample;
export function personalOnly(cards,reviews){
  if(!cards.length)return cards;
  if(!sample){
    const g=new Chess();
    sample=books[0].line.split(' ').map(m=>g.move(m).lan).join(' ');
  }
  const exclude=new Set(reviews.filter(r=>r?.moves===sample).map(r=>r.source));
  return cards.filter(c=>!exclude.has(c.source));
}
function score(value,side){
  const s=String(value||'').replace('−','-');
  if(!/^[+-]?(?:M\d+|\d+(?:\.\d+)?)$/.test(s))return NaN;
  return (side==='w'?1:-1)*(s.includes('M')?(s.startsWith('-')?-100:100):Number(s));
}
function moment(row){
  const g=new Chess(row.fen),side=g.turn(),pieces=g.board().flat().filter(Boolean);
  const m=legal(g,row.bestU);
  if(!m)return null;
  const c=chapter(row.theme||'Critical move',row.fen,[m.san]);
  const turn=Number(row.fen.split(' ')[5]);
  c.title=(side==='w'?'White':'Black')+' · Move '+turn+' · '+(row.theme||'Review');
  c.root.question='You played '+row.san+'. What would you try instead?';
  const after=c.root.kids[0], mate=g.isCheckmate();
  after.note='Crownforge chose '+m.san+(mate?' for checkmate.':'.')+
    (row.beforeText&&row.afterText?' After '+row.san+' the evaluation changed from '+row.beforeText+' to '+row.afterText+' for White.':'');
  // The continuation is feedback, not more compulsory quiz answers.
  let node=after;
  for(const san of (Array.isArray(row.line)?row.line:[]).slice(1,6)){
    const next=legal(g,san);if(!next)break;
    node=append(node,next.san);
  }
  const a=score(row.beforeText,side),b=score(row.afterText,side);
  if(row.reply&&/[+#x]/.test(row.reply))after.note+=' In the game, '+row.san+' was met by '+row.reply+'.';
  return {c,mate,opening:turn<=12&&pieces.length>=20,end:pieces.length<=10,
    swing:a>=1.5&&b<0.6, threat:row.reply&&/[+#x]/.test(row.reply),row};
}
export function collections(cards){
  const moments=[];
  for(const card of cards.slice(0,100)){
    try{const m=moment(card);if(m)moments.push(m)}catch{}
  }
  const counts=new Map();
  for(const {row} of moments)counts.set(row.theme,1+(counts.get(row.theme)||0));
  const groups=[
    ['All turning points',()=>true],
    ['Recurring mistakes',m=>counts.get(m.row.theme)>1],
    ['Opening mistakes',m=>m.opening],
    ['Missed mates in one',m=>m.mate],
    ['Lost advantages',m=>m.swing],
    ['Endgame technique',m=>m.end],
    ['Forcing replies',m=>m.threat]
  ];
  return groups.map(([title,test])=>({title,folder:'From my games',
    chapters:moments.filter(test).map(m=>m.c)})).filter(b=>b.chapters.length);
}
export function classicBook(b){
  const c=chapter(b.title,b.initial,b.moves||(b.line||'').split(' ').filter(Boolean));
  let node=c.root,ply=0;
  while(node){
    const q=b.chapters?.find(t=>t[0]===ply);
    if(q)node.question=q[2];
    const explanation=b.chapters?.find(t=>t[0]+1===ply)?.[4];
    node.note=[explanation,b.notes?.[ply]].filter(Boolean).join('\n');
    node=node.kids[0];ply++;
  }
  return {title:b.title,folder:b.players?'Master games':'My studies',chapters:[c]};
}
export function repertoire(lines,title){
  const c=chapter(title);
  for(const item of lines){
    const g=new Chess();
    let node=c.root;
    for(const move of item.line){
      const played=legal(g,move);if(!played)throw Error('Invalid opening move');
      node=append(node,played.san);
    }
    node.note=[item.eco,item.name,item.desc].filter(Boolean).join(' · ');
  }
  return {title,folder:'Repertoire',chapters:[c]};
}
