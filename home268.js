// Public homepage. The member bootstrap removes this tree before loading private routes.
(() => {
"use strict";
const root=document.getElementById("academy268");
if(!root || !root.isConnected)return;
const $ = id => document.getElementById('gm-'+id);
const all = selector => Array.from(root.querySelectorAll(selector));
const menu = $('menu'), nav = $('navigation'), dialog = $('paths');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const clickTarget=link=>document.getElementById(link.hash.slice(1));
const navLinks=all('#gm-navigation a');
const track=step=>import("./growth240.js").then(m=>m.log(step)).catch(()=>{});
function closeNav(){
 nav.classList.remove('open');
 menu.setAttribute('aria-expanded','false');
}
menu.onclick=()=>{
 const open=nav.classList.toggle('open');
 menu.setAttribute('aria-expanded',String(open));
};
document.addEventListener('click',e=>{if(!menu.contains(e.target))closeNav()});
document.addEventListener('keydown', e=>{
 if(e.key==='Escape' && nav.classList.contains('open')){closeNav();menu.focus()}
});
document.addEventListener('focusin',e=>{if(!e.target.closest('#academy268 .bar'))closeNav()});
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
function activeLink(){
 let active=navLinks[0];
 for(const link of navLinks.slice(1))if(clickTarget(link).getBoundingClientRect().top<=window.innerHeight*.36)active=link;
 for(const link of navLinks)if(active===link)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');
}
window.addEventListener('scroll',activeLink,{passive:true});
activeLink();
for(const b of document.querySelectorAll('#landing86 [data-start]'))b.onclick=()=>{
 track('cta');
 dialog.showModal();
};
dialog.querySelector('.close').onclick=()=>dialog.close();
dialog.onclick=e=>{
 if(e.target!==dialog)return;
 const r=dialog.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
};
// The first account import recognizes callback URLs. Give join its explicit route
// on a tagged visit without carrying unrelated query parameters into sign-up.
document.getElementById('landing86').addEventListener('click',e=>{
 const target=e.target.closest('[data-auth=join]');if(!target)return;
 if(dialog.open)dialog.close();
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
 if(code.split('-')[0]==='en'){title.innerHTML=headline;intro.textContent=description;return}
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

const lessons=[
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
const board=$('board'), files='abcdefgh', cells=new Map();
const pieceNames=['king','queen','rook','bishop','knight','pawn'];
const firstTip='Select a white piece, then its destination. You can also drag it.';
let index,lesson,position,selected,solved,hint,drag;
function buildBoard(){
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
  cells.set(id,cell);board.append(cell);
 }
}
function start(i,scroll=false){
 index=i;lesson=lessons[i];position={};selected=null;solved=hint=false;
 lesson.fen.split('/').forEach((row,r)=>{
  let f=0;
  for(const c of row){
   if(Number(c))f+=Number(c);else position[files[f++]+(8-r)]='KQRBNPkqrbnp'.indexOf(c);
  }
 });
 $('puzzleTitle').textContent=lesson.title;$('prompt').textContent=lesson.question;
 $('turn').textContent=lesson.name+' · White to move';
 $('feedback').textContent=firstTip;$('help').textContent='Show hint';
 all('.subjects button').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.lesson)===i));
 for(const [id,cell] of cells)cell.tabIndex=id===lesson.from?0:-1;
 render();
  if(scroll){
   if(dialog.open)dialog.close();
   $('puzzleTitle').focus({preventScroll:true});
   const area=$('lesson'), header=root.querySelector('.mast').offsetHeight;
   const top=area.getBoundingClientRect().top+scrollY-header;
   window.scrollTo({top:top+(innerWidth<=735?28:0),behavior:reduced.matches?'instant':'smooth'});
 }
}
function render(){
 for(const [id,cell] of cells){
  const p=position[id];
  cell.setAttribute('aria-label',id+(p===undefined?' empty':(p<6?' white ':' black ')+pieceNames[p%6]));
  cell.setAttribute('aria-pressed',String(selected===id));
  cell.classList.toggle('selected',selected===id);
  cell.classList.toggle('candidate',!!selected && lesson.moves.split(' ').includes(id));
  cell.classList.toggle('hint',hint && id===lesson.to);
  cell.classList.toggle('last',solved && [lesson.from,lesson.to].includes(id));
  cell.replaceChildren();
  if(p!==undefined)cell.append(window.academyPiece(p));
 }
}
function choose(id){
 if(solved||!id)return;
 track('puzzle');
 if(selected&&id===lesson.to){
  position[id]=index===2?1:position[selected];delete position[selected];
  solved=true;selected=null;hint=false;
  track('solved');
  $('turn').textContent=lesson.answer+' · Correct';
  $('feedback').textContent=lesson.why;$('help').textContent='Next lesson';
 } else if(id===lesson.from){
  selected=selected&&!hint?null:id;
  $('feedback').textContent=hint?lesson.hint:selected?'Choose a destination for the '+pieceNames[position[id]%6]+'.':firstTip;
 } else if(selected){
  $('feedback').textContent=lesson.moves.split(' ').includes(id)?'That move is legal. Try a different square to meet the goal.':'That piece can’t move there. Try one of the marked squares.';
 } else {
  $('feedback').textContent='For this exercise, try the '+pieceNames[position[lesson.from]%6]+' on '+lesson.from+'.';
 }
 render();
}
function release(){
 if(!drag)return;
 drag.icon?.remove();drag.cell.querySelector('svg')?.style.removeProperty('visibility');drag=null;
}
board.onpointerdown=e=>{
 if(e.button!==0||drag||solved)return;
 const cell=e.target.closest('.square268');if(!cell)return;
 e.preventDefault();board.setPointerCapture(e.pointerId);
 drag={cell,id:e.pointerId,x:e.clientX,y:e.clientY,from:cell.dataset.square};
};
board.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId||drag.from!==lesson.from)return;
 if(!drag.icon){
  if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;
  selected=drag.from;render();
  const piece=drag.cell.querySelector('svg');drag.icon=piece.cloneNode(true);
  piece.style.visibility='hidden';
  const size=drag.cell.offsetWidth;
  drag.icon.setAttribute('class','ghost');
  drag.icon.style.width=drag.icon.style.height=size+'px';root.append(drag.icon);
 }
 drag.icon.style.left=e.clientX+'px';drag.icon.style.top=e.clientY+'px';
};
board.onpointerup=e=>{
 if(!drag||drag.id!==e.pointerId)return;
 const dest=document.elementFromPoint(e.clientX,e.clientY)?.closest('.square268')?.dataset.square;
 const click=drag.icon?dest:drag.from===dest?dest:null;release();choose(click);
};
board.onlostpointercapture=board.onpointercancel=release;
board.oncontextmenu=e=>e.preventDefault();
$('help').onclick=()=>{
 if(solved){start((index+1)%lessons.length,true);return}
 hint=!hint;if(hint)track('hint');selected=hint?lesson.from:null;
 $('feedback').textContent=hint?lesson.hint:firstTip;
 $('help').textContent=hint?'Hide hint':'Show hint';render();
};
$('reset').onclick=()=>start(index);
all('[data-lesson]').forEach(b=>b.onclick=()=>start(+b.dataset.lesson,true));
buildBoard();start(3);

})();
