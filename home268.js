// Public homepage. The member bootstrap removes this tree before loading private routes.
(() => {
"use strict";
const root=document.getElementById("academy268");
if(!root || !root.isConnected)return;
const $ = id => document.getElementById('gm-'+id);
const all = selector => Array.from(root.querySelectorAll(selector));
const menu = $('menu'), nav = $('navigation');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const clickTarget=link=>document.getElementById(link.hash.slice(1));
const more=nav.querySelector('.more');
const track=step=>import("./growth240.js").then(m=>m.log(step)).catch(()=>{});
function closeNav(){
 nav.classList.remove('open');more.open=false;
 menu.setAttribute('aria-expanded','false');
}
matchMedia('(max-width:940px)').addEventListener('change',closeNav);
menu.onclick=()=>{
 const open=nav.classList.toggle('open');
 more.open=open;
 menu.setAttribute('aria-expanded',String(open));
 if(open)nav.querySelector('a').focus({preventScroll:true});
};
document.addEventListener('click',e=>{if(!menu.contains(e.target)&&(!more.contains(e.target)||e.target.closest('a')))closeNav()});
document.addEventListener('keydown', e=>{
 if(e.key==='Escape' && (more.open||nav.classList.contains('open'))){const dest=more.open&&!nav.classList.contains('open')?more.querySelector('summary'):menu;closeNav();dest.focus()}
});
document.addEventListener('focusin',e=>{if(!menu.contains(e.target)&&!nav.contains(e.target))closeNav()});
for(const link of all('a[href^="#gm-"]')) link.onclick=e=>{
 if(e.button!==0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
 const target=clickTarget(link);if(!target)return;
 e.preventDefault();
 closeNav();
 target.tabIndex=-1;
 target.focus({preventScroll:true});
 const top=target.getBoundingClientRect().top+scrollY-root.querySelector('.mast').offsetHeight;
 window.scrollTo({top:Math.max(0,top),behavior:reduced.matches?'instant':'smooth'});
};

// The first account import recognizes callback URLs. Give join its explicit route
// on a tagged visit without carrying unrelated query parameters into sign-up.
document.getElementById('landing86').addEventListener('click',e=>{
 const target=e.target.closest('[data-auth=join]');if(!target)return;

 if((location.search||location.hash) && !window.openAccess90 && !new URLSearchParams(location.search).has('join')){
   e.preventDefault();
   e.stopPropagation();
   location.assign('/?join=1');
 }
},true);
document.getElementById('coachLink240').addEventListener('click',()=>{
 document.getElementById('review268').open=true;
});
document.querySelector('#inline240 [data-visit="lesson86"]').addEventListener('click',()=>{
 document.getElementById('review268').open=true;
});
const title=document.getElementById('promise240');
const headline=title.innerHTML, intro=root.querySelector('.intro > p'), description=intro.textContent;
function locale(){
 const code=document.documentElement.lang||'en';
 if(!title.firstElementChild)return;
 if(code.split('-')[0]==='en'){if(title.innerHTML!==headline)title.innerHTML=headline;if(intro.textContent!==description)intro.textContent=description;return}
 const t=window.publicLocale90?.t;
 if(!t)return;
 const first=document.createElement('span'),last=document.createElement('em');
 first.textContent=t('play');last.textContent=t('improve');
 title.replaceChildren(first,document.createElement('br'),last);
 intro.textContent=t('intro');
}
window.addEventListener('locale90',locale);
locale();
all('.audiences details').forEach(item=>item.ontoggle=()=>{if(item.open)all('.audiences details').forEach(other=>{if(item!==other)other.open=false})});

// The first five topics use complete legal move lists. Extra drills retain their guided piece.
const lessons=[
 {"name":"Openings","slug":"openings","title":"Play the Italian Game.","question":"After 1.e4 e5 2.Nf3 Nc6, develop a bishop so it attacks the pawn on f7.","fen":"r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R","from":"f1","to":"c4","legal":["f3g5","f3e5","f3h4","f3d4","f3g1","h1g1","f1a6","f1b5","f1c4","f1d3","f1e2","e1e2","d1e2","b1c3","b1a3","h2h3","g2g3","d2d3","c2c3","b2b3","a2a3","h2h4","g2g4","d2d4","c2c4","b2b4","a2a4"],"answer":"Bc4","hint":"Which bishop can target f7 in one move?","why":"3.Bc4 attacks f7, a pawn defended only by the king. The bishop also clears f1, so White can castle kingside on a later turn."},
 {"name":"Middlegames","slug":"middlegames","title":"Find a knight outpost.","question":"Move your knight into Black’s half. Find a square where a white pawn protects it and no black pawn can drive it away.","fen":"r2q1rk1/pp2bppp/2np4/2p1p3/4P3/2N1B3/PPPQ1PPP/3R1RK1","from":"c3","to":"d5","legal":["e3h6","e3g5","e3c5","e3f4","e3d4","c3d5","c3b5","c3a4","c3e2","c3b1","d2d6","d2d5","d2d4","d2d3","d2e2","d2e1","d2c1","g1h1","f1e1","d1e1","d1c1","d1b1","d1a1","h2h3","g2g3","f2f3","b2b3","a2a3","h2h4","g2g4","f2f4","b2b4","a2a4"],"answer":"Nd5","hint":"Compare b5 and d5. Which square can a black pawn still attack?","why":"On d5 the knight attacks the bishop on e7. White’s e4-pawn supports the knight, and Black’s c5- and e5-pawns have advanced too far to drive it away."},
 {"name":"Endgames","slug":"endgames","title":"Which promotion wins?","question":"Advance your last pawn and choose a piece. Watch out for stalemate.","fen":"8/k1P5/2K5/8/8/8/8/8","from":"c7","to":"c8","legal":["c6d7","c6d6","c6d5","c6c5","c6b5","c7c8q","c7c8r","c7c8b","c7c8n"],"answer":"c8=R","hint":"After you promote, leave Black just one legal move.","why":"A queen covers a6 and causes stalemate. A rook leaves a6 open, forcing the king there. After 1.c8=R Ka6, 2.Ra8 is checkmate."},
 {"name":"Tactics","slug":"tactics","title":"Find the fork.","question":"Check the black king and attack the queen with the same move.","fen":"6k1/pp1q1p1p/2p3p1/3N4/8/6P1/PP3P1P/3Q2K1","from":"d5","to":"f6","legal":["d5e7","d5c7","d5f6","d5b6","d5f4","d5b4","d5e3","d5c3","g1g2","g1h1","g1f1","d1h5","d1g4","d1d4","d1a4","d1f3","d1d3","d1b3","d1e2","d1d2","d1c2","d1f1","d1e1","d1c1","d1b1","d1a1","g3g4","h2h3","f2f3","b2b3","a2a3","h2h4","f2f4","b2b4","a2a4"],"answer":"Nf6+","hint":"Look for a square one knight move from both g8 and d7.","why":"The knight on f6 attacks the king and queen at once. Black must move the king. After 22...Kh8, 23.Nxd7 wins the queen. The same fork works against ...Kf8 and ...Kg7."},
 {"name":"Game analysis","slug":"analysis","title":"Checkmate in one.","question":"Black’s rook is attacking your pawns. Can you end the game before Black moves again?","fen":"6k1/pp3ppp/1bn5/3p4/3P4/2PB1N2/Pr3PPP/4R1K1","from":"e1","to":"e8","legal":["f3g5","f3e5","f3h4","f3d2","d3h7","d3g6","d3a6","d3f5","d3b5","d3e4","d3c4","d3e2","d3c2","d3f1","d3b1","g1h1","g1f1","e1e8","e1e7","e1e6","e1e5","e1e4","e1e3","e1e2","e1f1","e1d1","e1c1","e1b1","e1a1","c3c4","h2h3","g2g3","a2a3","h2h4","g2g4","a2a4"],"answer":"Re8#","hint":"Look at the three pawns in front of Black’s king. Where could the king escape?","why":"The rook controls the eighth rank. Black’s own pawns on f7, g7 and h7 block every escape. No black piece can capture the rook or block the check."},
 {name:'Openings',title:'Develop with tempo.',fen:'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR',from:'g1',to:'f3',moves:'e2 f3 h3',
  question:'Both players have pushed their king’s pawn two squares. Develop a knight while attacking Black’s pawn on e5.',
  hint:'Move the knight on g1 toward the center. From f3 it will attack e5.',
  answer:'2. Nf3',why:'Your knight attacks e5 and clears g1 for castling. One move serves two purposes.'},
 {name:'Middlegames',title:'Claim an outpost.',fen:'r1bq1rk1/pp3pbp/3p1np1/2p1p3/4P3/2NP1NP1/PPP2PBP/R1BQ1RK1',from:'c3',to:'d5',moves:'a4 b1 b5 d5 e2',
  question:'Find a square on the fifth rank for the knight on c3 where your e-pawn can support it and no enemy pawn can chase it away.',
  hint:'The c5 and e5 pawns have advanced too far to attack d5. Your pawn on e4 guards that square.',
  answer:'Nd5',why:'Black can exchange knights, but no black pawn can chase yours off d5. If Black plays …Nxd5, you can recapture with exd5.'},
 {name:'Endgames',title:'Make a new queen.',fen:'4k3/6P1/6K1/8/8/8/8/8',from:'g7',to:'g8',moves:'g8',
  question:'Your last pawn is one move from promotion. Push it to the last rank to make a queen with check.',
  hint:'Advance the pawn from g7 to g8. In this example it promotes to a queen automatically.',
  answer:'g8=Q+',why:'The new queen checks the king along the eighth rank. Now your king and queen can work together to deliver mate.'},
 {name:'Tactics',title:'Find the fork.',fen:'3q3k/pp4pp/8/4N3/8/8/PP3PPP/6K1',from:'e5',to:'f7',moves:'c4 c6 d3 d7 f3 f7 g4 g6',
  question:'Black’s king and queen are on the same rank. Can you attack both with a single knight move?',
  hint:'A knight on f7 attacks both d8 and h8. Give check first, then take the queen.',
  answer:'Nf7+',why:'The king has to escape the check. On your next move, the knight can take the queen on d8.'},
 {name:'Game Analysis',title:'Spot the missed mate.',fen:'6k1/5ppp/8/8/8/8/r4PPP/4R1K1',from:'e1',to:'e8',moves:'a1 b1 c1 d1 f1 e2 e3 e4 e5 e6 e7 e8',
  question:'In this sample game, White played 1. Rd1 and missed a win. Go back one move and find checkmate with the rook.',
  hint:'Black’s own pawns block every escape to the seventh rank. Give check on the eighth rank.',
  answer:'Re8#',why:'The rook controls the back rank and the king is trapped behind its own pawns. Black’s rook cannot block the check.'}
];
const promotion=$('promote');
const board=$('board'), files='abcdefgh', cells=new Map();
const pieceNames=['king','queen','rook','bishop','knight','pawn'];
const firstTip='Tap a white piece, then its destination. You can also drag or use the arrow keys and Enter.';
let index,lesson,position,selected,solved,hint,drag;
function buildBoard(){
 const squares=document.createDocumentFragment();
 for(let rank=8;rank;rank--)for(let f=0;f<8;f++){
  const id=files[f]+rank;
  const cell=document.createElement('button');
  cell.dataset.square=id;
  cell.className='square268'+((rank+f)%2?' dark':'');
  if(f===0)cell.dataset.r=rank;
  if(rank===1)cell.dataset.f=files[f];
  cell.onclick=e=>{if(e.detail===0)choose(id)};
  cell.onkeydown=e=>{
    const delta={ArrowRight:1,ArrowLeft:-1,ArrowDown:8,ArrowUp:-8}[e.key];
    if(!delta)return;
    e.preventDefault();
    const idx=(8-rank)*8+f;
    if((f===7 && delta===1)||(f===0 && delta===-1))return;
    const next=board.children[idx+delta];
    if(next){cell.tabIndex=-1;next.tabIndex=0;next.focus({preventScroll:true})}
  };
  cells.set(id,cell);squares.append(cell);
 }
 board.append(squares);
}
function start(i,scroll=false){
 $('lesson').querySelector('.mateInvite291')?.remove();
 release();promotion.hidden=true;board.inert=false;index=i;lesson=lessons[i];position={};selected=null;solved=hint=false;
 lesson.fen.split('/').forEach((row,r)=>{
  let f=0;
  for(const c of row){
   if(Number(c))f+=Number(c);else position[files[f++]+(8-r)]='KQRBNPkqrbnp'.indexOf(c);
  }
 });
 $('puzzleTitle').textContent=lesson.title;$('prompt').textContent=lesson.question;
 $('turn').textContent=lesson.name+' · White to move';
 $('feedback').textContent=firstTip;$('help').textContent='Show hint';$('help').disabled=false;
 all('.subjects button').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.lesson)===i));
 for(const [id,cell] of cells)cell.tabIndex=id===lesson.from?0:-1;
 render();
  if(scroll){

   $('puzzleTitle').focus({preventScroll:true});
   const area=$('lesson'), header=root.querySelector('.mast').offsetHeight;
   const startTop=area.getBoundingClientRect().top+scrollY-header;
   // Keep a complete board below the sticky mast even with enlarged text.
   const rect=board.getBoundingClientRect();
   const top=innerWidth<=735 ? Math.max(startTop,
     Math.min(rect.bottom+scrollY-innerHeight+12,rect.top+scrollY-header-8)) : startTop;
   // A touch scroll can cancel a long animated jump back from the footer.
   window.scrollTo({top,behavior:(innerWidth<=735||reduced.matches)?'instant':'smooth'});
 }
}
// The second board can be well below the initial puzzle. Keep its keyboard
// targets and labels available immediately, paint artwork as it approaches.
let paintPieces=!window.IntersectionObserver;
if(!paintPieces){
 const reveal=()=>{
  if(paintPieces)return;
  paintPieces=true;
  observer.disconnect();
  render();
 };
 const observer=new IntersectionObserver(entries=>{
  if(entries.some(entry=>entry.isIntersecting))reveal();
 },{rootMargin:'160px'});
 observer.observe(board);
 for(const event of ['focusin','pointerdown'])board.addEventListener(event,reveal,{once:true,capture:true});
 window.addEventListener('beforeprint',reveal,{once:true});
}
function render(){
 for(const [id,cell] of cells){
  const p=position[id];
  const label=id+(p===undefined?' empty':(p<6?' white ':' black ')+pieceNames[p%6]);
  if(cell.getAttribute('aria-label')!==label)cell.setAttribute('aria-label',label);
  const pressed=String(selected===id);
  if(cell.getAttribute('aria-pressed')!==pressed)cell.setAttribute('aria-pressed',pressed);
  cell.classList.toggle('selected',selected===id);
  cell.classList.toggle('candidate',!!selected && canMove(selected,id));
  cell.classList.toggle('hint',hint && id===lesson.to);
  cell.classList.toggle('last',solved && [lesson.from,lesson.to].includes(id));
  if(!paintPieces)continue;
  const current=cell.firstElementChild;
  if(p===undefined)current?.remove();
  else if(current?.dataset.slot!==String(p))cell.replaceChildren(window.academyPiece(p));
 }
}
function canMove(from,to){
 return lesson.legal ? lesson.legal.some(m=>m.startsWith(from+to)) : from===lesson.from&&lesson.moves.split(' ').includes(to);
}
function movable(id){
 return lesson.legal ? lesson.legal.some(m=>m.startsWith(id)) : id===lesson.from;
}
function finish(){
 position[lesson.to]=index===2?2:index===7?1:position[lesson.from];
 delete position[lesson.from];
 solved=true;selected=null;hint=false;
 track('solved');
 $('turn').textContent=lesson.answer+' · Correct';
 $('feedback').textContent=lesson.why;
 if(index===4)window.firstMate291?.($('lesson').querySelector('.task'),'e1e8');
 $('help').textContent='Show hint';$('help').disabled=true;
 render();
}
function closePromotion(){
 promotion.hidden=true;board.inert=false;$('help').disabled=false;
 cells.get('c7').focus({preventScroll:true});
}
for(const b of promotion.querySelectorAll('[data-promote]'))b.onclick=()=>{
 if(promotion.hidden||index!==2)return;
 closePromotion();
 if(b.dataset.promote==='r')return finish();
 selected=null;hint=false;
 $('help').textContent='Show hint';
 $('feedback').textContent=b.dataset.promote==='q'?'Stalemate. The queen covers a6, leaving Black no legal move. Try another promotion.':'A king with just one bishop or knight cannot give mate. Try another promotion.';
 render();
};
$('cancelPromotion').onclick=()=>{
 closePromotion();
 selected=null;hint=false;
 $('help').textContent='Show hint';
 $('feedback').textContent=firstTip;
 render();
};
// WebKit may return focus to the page after a touch ends on the board.
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||e.defaultPrevented||promotion.hidden||!promotion.isConnected||
    nav.classList.contains('open')||more.open||document.querySelector('dialog[open]'))return;
 e.preventDefault();
 $('cancelPromotion').click();
},true);
function choose(id){
 if(solved||!id||!promotion.hidden)return;
 track('puzzle');
 if(selected===lesson.from&&id===lesson.to){
  if(index===2){
   promotion.hidden=false;board.inert=true;$('help').disabled=true;
   promotion.querySelector('button').focus({preventScroll:true});
   return;
  }
  return finish();
 }
 if(movable(id)){
  selected=selected===id&&!hint?null:id;
  $('feedback').textContent=hint?lesson.hint:selected?'Choose a destination for the '+pieceNames[position[id]%6]+'.':firstTip;
 }else if(selected){
  $('feedback').textContent=canMove(selected,id)?'That move is legal. Try another move to meet the goal.':'That piece can’t move there. Try one of the marked squares.';
 }else{
  $('feedback').textContent='For this exercise, try the '+pieceNames[position[lesson.from]%6]+' on '+lesson.from+'.';
 }
 render();
}
function release(e){
 if(!drag || (e && e.pointerId!==drag.id))return;
 const d=drag;
 drag=null;
 d.icon?.remove();
 d.cell.querySelector('svg')?.style.removeProperty('visibility');
 if(board.hasPointerCapture(d.id))board.releasePointerCapture(d.id);
}
board.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0||drag||solved||!promotion.hidden)return;
 const cell=e.target.closest('.square268');
 if(!cell || !board.contains(cell))return;
 e.preventDefault();
 try{board.setPointerCapture(e.pointerId)}catch{return}
 drag={cell,id:e.pointerId,x:e.clientX,y:e.clientY,from:cell.dataset.square};
};
board.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId||!movable(drag.from))return;
 if(!drag.icon){
  if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;
  selected=drag.from;
  render();
  const piece=drag.cell.querySelector('svg');
  if(!piece){release();return}
  const size=drag.cell.getBoundingClientRect().width;
  drag.lift=e.pointerType==='touch'?Math.min(30,Math.round(size*.6)):0;
  drag.icon=piece.cloneNode(true);
  drag.icon.setAttribute('class','ghost');
  drag.icon.setAttribute('aria-hidden','true');
  Object.assign(drag.icon.style,{width:size+'px',height:size+'px',left:'0',top:'0'});
  piece.style.visibility='hidden';
  root.append(drag.icon);
 }
 drag.icon.style.transform='translate3d('+e.clientX+'px,'+(e.clientY-drag.lift)+'px,0) translate(-50%,-50%)';
};
board.onpointerup=e=>{
 if(!drag||drag.id!==e.pointerId)return;
 const cell=document.elementFromPoint(e.clientX,e.clientY)?.closest('.square268');
 const dest=cell && board.contains(cell)?cell.dataset.square:null;
 const click=drag.icon?dest:drag.from===dest?dest:null;
 release();
 if(click)choose(click);
};
board.onlostpointercapture=board.onpointercancel=release;
document.addEventListener('visibilitychange',()=>{if(document.hidden)release()});
window.addEventListener('pagehide',()=>release());
board.oncontextmenu=e=>e.preventDefault();
$('help').onclick=()=>{
 if(solved)return;
 hint=!hint;if(hint)track('hint');selected=hint?lesson.from:null;
 $('feedback').textContent=hint?lesson.hint:firstTip;
 $('help').textContent=hint?'Hide hint':'Show hint';render();
};
$('reset').onclick=()=>start(index);
all('[data-lesson]').forEach(b=>b.onclick=()=>start(+b.dataset.lesson,true));
document.getElementById('heroNext291').onclick=event=>{
 event.target.closest('dialog')?.close();
 start(0,true);
};
$('next').onclick=()=>start(index<5?(index+1)%5:5+(index-4)%5,true);
$('finish').onclick=()=>start(4,true);
function linkedLesson(){
 const i=lessons.findIndex(l=>l.slug&&location.hash==='#'+l.slug);
 if(i<0||!root.isConnected)return;
 start(i,true);
}
buildBoard();start(0);
window.addEventListener('hashchange',linkedLesson);
if(document.readyState==='complete')linkedLesson();
else window.addEventListener('load',linkedLesson,{once:true});

})();
