// Lessons remain playable if an older offline cache lacks the optional renderer.
if(typeof document!=='undefined')import('./board-motion.js').catch(()=>{});
import {Chess} from './assets/chess.mjs';
import {lessons,plan,play,extract,nextRecord} from './study243.mjs';

const add=(parent,tag,value,cls)=>{
  const el=document.createElement(tag);
  if(value!=null)el.textContent=value;
  if(cls)el.className=cls;
  parent.append(el);
  return el;
};
function action(parent,label,fn){
  const el=add(parent,'button',label);
  el.type='button';
  el.onclick=()=>{if(!window.inMatch)fn()};
  return el;
}
const player=window.academyLocalProfile;
const key=player&&player!=='guest'?'gm-lessons243:'+player:null;
let state={cards:[],progress:{},history:[]},stored=false;
function read(){
  if(!key)return;
  try{
    const s=JSON.parse(localStorage.getItem(key));
    if(s&&Array.isArray(s.cards)&&s.progress&&Array.isArray(s.history)){
      state=s;stored=true;
    }
  }catch{}
}
read();
function save(){
  stored=false;
  if(key){
    try{localStorage.setItem(key,JSON.stringify(state));stored=true}catch{}
    window.dispatchEvent(new CustomEvent('archive246',{detail:{owner:player,op:'plan',data:state}}));
  }
}
const names={k:'king',q:'queen',b:'bishop',n:'knight',p:'pawn',r:'rook'};
export function drill(root,c,onDone){
  root.replaceChildren();
  root.classList.add('study243');
  const game=new Chess(c.fen),black=game.turn()==='b';
  const box=add(root,'div',null,'exercise243'),left=add(box,'div'),right=add(box,'div');
  const board=add(left,'div',null,'squares243');
  board.setAttribute('role','group');
  board.setAttribute('aria-label','Chessboard, '+(black?'Black':'White')+' at bottom');
  const heading=publicBoard===root?'h2':'h3';
  add(right,heading,(black?'Black':'White')+' to move · '+c.theme);
  if(root!==publicBoard)add(right,'p',c.title);
  add(right,'p',c.prompt);
  const status=add(right,'p','Select a piece, then a highlighted square.');
  status.setAttribute('role','status');
  const controls=add(right,'div',null,'choices243');
  const squares=new Map();
  let selected='',moves=[],complete=false,clean=true,done=false,down;
  const files=black?'hgfedcba':'abcdefgh';
  for(let i=0;i<64;i++){
    const sq=files[i%8]+(black?1+(i>>3):8-(i>>3));
    const b=action(board,'',()=>choose(sq));
    b.dataset.cell=sq;
    b.dataset.shade=(i+(i>>3))%2;
    squares.set(sq,b);
  }
  // Insertion order follows the visible ranks for both orientations.
  const cells=[...squares.values()];
  function activate(i){cells.forEach((b,j)=>b.tabIndex=i===j?0:-1)}
  activate(0);
  board.addEventListener('focusin',e=>{
    const i=cells.indexOf(e.target);
    if(i>=0)activate(i);
  });
  board.addEventListener('keydown',e=>{
    const i=cells.indexOf(e.target);
    const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-8,ArrowDown:8}[e.key];
    if(i<0||!step||e.ctrlKey||e.metaKey||e.altKey)return;
    e.preventDefault();
    if((step===1&&i%8===7)||(step===-1&&i%8===0))return;
    cells[i+step]?.focus();
  });
  function paint(){
    const last=game.history({verbose:true}).at(-1);
    for(const [sq,b] of squares){
      b.classList.toggle("recent243",last?.from===sq||last?.to===sq);
      const p=game.get(sq);
      b.replaceChildren();
      b.setAttribute('aria-pressed',String(selected===sq));
      b.setAttribute('aria-label',sq+(p?' '+(p.color==='w'?'White ':'Black ')+names[p.type]:''));
      b.classList.toggle('target243',moves.some(m=>m.to===sq));
      if(p)b.append(window.academyPiece('kqrbnp'.indexOf(p.type)+(p.color==='w'?0:6)));
      if(sq[0]===files[0])add(b,'span',sq[1],'rank243');
      if(+sq[1]===(black?8:1))add(b,'span',sq[0],'file243');
    }
  }
  let started=performance.now();
  function attempt(u){
    const move=play(game,u);
    if(!move)return;
    controls.replaceChildren();
    if(lessons.includes(c)&&crypto.randomUUID){
      window.dispatchEvent(new CustomEvent('move245',{detail:{slug:c.slug,id:crypto.randomUUID(),move:u,ms:Math.min(2147483647,Math.round(performance.now()-started))}}));
      started=performance.now();
    }
    if(u!==c.uci){
      clean=false;
      const reply=game.moves({verbose:true}).find(m=>m.san.endsWith('#')||m.to===move.to&&m.captured);
      status.textContent=move.san+' is legal. '+(reply?'Consider the reply '+reply.san+'. ':'')+'Try the requested idea again.';
      game.undo();selected='';moves=[];paint();tools();return;
    }
    selected='';moves=[];complete=true;paint();
    status.textContent=c.why.startsWith(move.san+' ')?c.why:move.san+' · '+c.why;
    add(controls,'p',c.question);
    const options=[c.right,c.wrong];
    if(Math.random()<.5)options.reverse();
    for(const answer of options)action(controls,answer,()=>{
      if(done)return;
      if(answer!==c.right){clean=false;status.textContent='Look again. '+c.why;return}
      done=true;controls.replaceChildren();
      status.textContent=clean?'Correct on the first try.':'Correct after practice. Try it again from memory.';
      onDone(clean,controls);
      controls.querySelector('button')?.focus();
    });
    controls.querySelector('button')?.focus();
  }
  function choose(sq){
    if(complete||window.inMatch)return;
    const p=game.get(sq);
    if(p?.color===game.turn()){
      selected=sq;moves=game.moves({square:sq,verbose:true});paint();
      status.textContent=moves.length?'From '+sq+' · '+[...new Set(moves.map(m=>m.to))].join(', '):'No legal moves from '+sq+'.';
      controls.replaceChildren();tools();return;
    }
    const options=moves.filter(m=>m.to===sq);
    if(!options.length){status.textContent='Choose a legal destination for your piece.';return}
    if(!options[0].promotion)return attempt(selected+sq);
    controls.replaceChildren();status.textContent='Choose a promotion piece.';
    for(const m of options)action(controls,names[m.promotion],()=>attempt(m.from+m.to+m.promotion));
    controls.querySelector("button")?.focus();
  }
  function tools(){
    action(controls,'Hint',()=>{clean=false;status.textContent='Look at the '+names[game.get(c.uci.slice(0,2)).type]+' on '+c.uci.slice(0,2)+'.'});
    action(controls,'Show move',()=>{clean=false;attempt(c.uci)});
  }
  board.onpointerdown=e=>{
    down=null;
    if(!e.isPrimary||e.button!==0||complete)return;
    const sq=e.target.closest('button')?.dataset.cell;
    if(game.get(sq)?.color!==game.turn())return;
    down={sq,x:e.clientX,y:e.clientY,id:e.pointerId};
  };
  board.onpointermove=e=>{
    if(!down||down.id!==e.pointerId||complete)return;
    const dx=e.clientX-down.x,dy=e.clientY-down.y;
    if(!down.drag&&Math.hypot(dx,dy)<7)return;
    if(!down.drag){down.drag=true;board.setPointerCapture(e.pointerId);choose(down.sq)}
    const piece=squares.get(down.sq).querySelector('svg');
    if(piece)piece.style.cssText='position:relative;z-index:4;transform:translate('+dx+'px,'+dy+'px)';
  };
  board.onpointerup=e=>{
    const d=down;down=null;
    if(!d?.drag)return;
    const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-cell]');
    paint();
    if(target&&board.contains(target)&&target.dataset.cell!==d.sq)choose(target.dataset.cell);
    else{selected='';moves=[];paint()}
  };
  board.onpointercancel=()=>{down=null;paint()};
  paint();tools();
}
window.addEventListener('archiveLive286',({detail})=>{
  if(!key||detail.owner!==player||!detail.changed.includes('plan'))return;
  read();
  const root=document.getElementById('myStudy243');
  if(root?.parentElement.open&&!root.querySelector('.squares243,details[open]')&&!root.contains(document.activeElement))coach(root);
});
export function coach(root){
  read();root.replaceChildren();root.classList.add('study243');
  const auto=Number(window.academyHome84?.rating);
  const rating=state.level||(auto>=100&&auto<=4000?auto:400);
  const order=plan(state,rating,Date.now());
  const due=order.filter(c=>state.progress[c.slug]?.due<=Date.now());
  const finished=lessons.filter(c=>state.progress[c.slug]);
  const earned=finished.filter(c=>state.progress[c.slug].stage>0);
  const badges=[[1,'First solution'],[4,'Tactical scout'],[7,'Endgame explorer'],[10,'Complete set']].filter(([n])=>earned.length>=n).map(x=>'★ '+x[1]);
  const label=add(root,'label','Practice level ');
  const select=add(label,'select');
  for(const n of [0,200,600,1000,1400,1800,2200]){
    const o=add(select,'option',n?String(n):auto>=100?'Academy · '+auto:'Starter · 400');
    o.value=n;o.selected=n===(state.level||0);
  }
  select.onchange=()=>{state.level=+select.value;state.levelAt=Date.now();save();coach(root)};
  add(root,'p',finished.length+'/10 lessons completed · '+due.length+' due · '+state.cards.length+' game positions');
  add(root,'p',badges.join('   ')||'Earn a badge with your first unassisted solution.');
  const milestone=[600,1000,1400,1800,2200].find(n=>n>rating)||2200;
  const band=lessons.filter(c=>c.rating<milestone);
  add(root,'p','Through '+milestone+' · '+band.filter(c=>earned.includes(c)).length+'/'+band.length+' independent solves. These are training targets only.');
  if(state.summary)add(root,'p',state.summary);
  else add(root,'p','In Game Review, select your side and choose “Build practice set” after analysis.');
  if(state.history.length>=2){
    const first=state.history[0],last=state.history.at(-1);
    add(root,'p','Academy rating on practice days · '+first.day+' '+first.value+' → '+last.day+' '+last.value);
  }
  add(root,'small',stored?'Saved on this device · Syncs when connected.':'Progress is saved on this device when storage is available.');
  add(root,'h3','Today’s 10 minutes');
  add(root,'p','Start with '+order[0].theme.toLowerCase()+(due.length?' — review due.':state.cards.includes(order[0])?' from your game.':' at your practice level.')+' Spend three minutes per position, then explain one idea from memory.');
  const list=add(root,'div',null,'choices243'),body=add(root,'div');
  function start(c){
    drill(body,c,(clean,actions)=>{
      read();
      const next=nextRecord(state.progress[c.slug],clean,Date.now());
      next.updated=Date.now();state.progress[c.slug]=next;
      if(lessons.includes(c))window.dispatchEvent(new CustomEvent('lessonSolved244',{detail:{slug:c.slug,actions}}));
      if(auto>=100&&auto<=4000){
        const day=new Date().toLocaleDateString();
        if(state.history.at(-1)?.day!==day)state.history.push({day,value:auto});
        else state.history.at(-1).value=auto;
        state.history=state.history.slice(-90);
      }
      save();add(actions,'p','Next review · '+new Date(next.due).toLocaleString()+(stored?'':' · Session only'));
      action(actions,'Refresh plan and badges',()=>coach(root));
    });
    body.scrollIntoView({block:'nearest'});
  }
  order.slice(0,3).forEach((c,i)=>action(list,(i+1)+' · '+c.title,()=>start(c)));
  const more=add(root,'details');add(more,'summary','All lessons and game positions');
  const all=add(more,'div',null,'choices243');
  for(const c of order)action(all,c.title,()=>{more.open=false;start(c)});
  add(root,'a','Articles and study guides →').href='/study-room/';
}
export function prepare(root,rows,side,depth){
  if(window.inMatch||!key||!root.isConnected)return;
  read();
  const {summary,cards}=extract(rows,side,depth);
  if(cards.length){
    state.cards=[...cards,...state.cards.filter(old=>!cards.some(c=>c.slug===old.slug))].slice(0,30);
    const valid=new Set([...lessons,...state.cards].map(c=>c.slug));
    for(const id of Object.keys(state.progress))if(!valid.has(id))delete state.progress[id];
    state.summary=summary;state.summaryAt=Date.now();save();
  }
  root.textContent=summary+(cards.length?' '+cards.length+' positions ready in My coach → Practice plan.'+(stored?' Syncs when connected.':' Session only.'):'');
  if(rows.length)window.dispatchEvent(new CustomEvent('review245',{detail:{root,rows,side,summary}}));
  const active=document.getElementById('myStudy243');
  if(active?.parentElement.open)coach(active);
}
const publicBoard=document.querySelector('[data-practice243]');
if(publicBoard){
  const c=lessons.find(x=>x.slug===publicBoard.dataset.practice243);
  if(c)drill(publicBoard,c,(_,actions)=>action(actions,'Try again',()=>location.reload()));
}
