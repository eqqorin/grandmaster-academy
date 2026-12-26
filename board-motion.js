// Presentation only. Existing square handlers own legality, promotions,
// lesson scoring, clocks, premoves and online move submission.
const grids = '.board,.dailyPuzzle121,.c14-board,#mateBoard,#guestBoard233,#phBoard99,#queueBoard99,#homePreview184,.squares243,#board,.practice240 .squares,.dtBoard,.pa97board';
const clickOnly = '#readerBoard,#studyBoard,#duelBoard113,#posBoard113,#queueBoard99,#phBoard99,.c14-board,.practice240 .squares,#shareBoard112,.sc-board-panel .board';
const selected = '.selected,.chosen,[aria-pressed=true],.c14-selected';
const legal = '.legal,.target,.q-target,.c14-target,.st-legal';
const cells = '[data-square],[data-cell],[data-at]';
const previous = new WeakMap(), drops = new WeakMap(), effects = new WeakMap();
const quiet = matchMedia('(prefers-reduced-motion: reduce)');
const types = 'KQRBNPkqrbnp';
const key = t => t.dataset.square || t.dataset.cell || t.dataset.at;
const sprite = t => t.querySelector('.piece-custom,svg[data-man],svg:not(.annotation)');
const duration = () => quiet.matches || window.academyEco || document.hidden ? 0 :
  Math.min(300, Number((globalThis.academyViews ?? document).getElementById('motion85')?.value ?? 155));
function code(tile,icon) {
  const raw = tile.dataset.pieceSignature || tile.dataset.piece;
  if (raw === '-') return '';
  const index = icon?.dataset.original;
  if (index != null) return types[index] || '';
  if(icon?.dataset.slot!=null)return types[icon.dataset.slot]||'';
  const id = raw || icon?.dataset.man;
  if (/^[wb][kqrbnp]$/i.test(id)) return id[0]==='w'?id[1].toUpperCase():id[1].toLowerCase();
  return types['♔♕♖♗♘♙♚♛♜♝♞♟'.indexOf(tile.firstChild?.nodeValue?.[0] || ' ')] || '';
}

// Only animate one move. A flip, reset, setup edit or history jump must
// never sweep unrelated pieces across the board.
export function changes(before, after) {
  const lost=[], gained=[];
  for(let i=0;i<64;i++) {
    if(before[i]===after[i])continue;
    if(before[i])lost.push(i);
    if(after[i])gained.push(i);
  }
  if(!gained.length || gained.length>2 || lost.length>2)return;
  const moves=[];
  for(const to of gained) {
    const p=after[to];
    const from=lost.find(i=>before[i]===p && !after[i]) ??
      lost.find(i=>!after[i] && (to<8 || to>=56) && /[qrbn]/i.test(p) &&
        before[i]===(p===p.toUpperCase()?'P':'p') && Math.abs((i>>3)-(to>>3))===1);
    if(from==null || moves.some(m=>m.from===from))return;
    moves.push({from,to});
  }
  if(moves.length===2 && !['KR','RK','kr','rk'].includes(gained.map(i=>after[i]).join('')))return;
  const capture=lost.find(i=>!moves.some(m=>m.from===i));
  if(capture!=null && !after[capture] && !/^[pP]$/.test(before[capture]))return;
  return {moves,capture};
}

function slide(node,x,y,ms) {
  if(!node?.animate || !ms || (!x&&!y))return;
  const tile=node.tagName==='PIECE'?node:node.parentElement;
  tile.classList.add('moving85');
  const a=node.animate([{translate:x+'px '+y+'px'},{translate:'0 0'}],
    {duration:ms,easing:'cubic-bezier(.18,.76,.23,1)'});
  a.oncancel=a.onfinish=()=>tile.classList.remove('moving85');
}
function fade(root,cell,old,ms) {
  if(!old || !cell || !ms || !Element.prototype.animate)return;
  const rect=cell.getBoundingClientRect();
  if(!rect.width)return;
  const copy=old.cloneNode(true);
  if(old.querySelector('canvas'))copy.querySelector('canvas')?.getContext('2d')?.drawImage(old.querySelector('canvas'),0,0);
  const host=root.closest('dialog[open]') || document.body;
  const ghost=document.createElement('div');
  ghost.setAttribute('aria-hidden','true');
  ghost.style.cssText='position:fixed;pointer-events:none;display:grid;place-items:center;z-index:50;contain:layout paint;';
  Object.assign(ghost.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});
  copy.style.cssText='width:96%;height:96%;display:grid;place-items:center;pointer-events:none';
  if(copy.firstElementChild && copy.tagName==='SPAN')copy.firstElementChild.style.cssText='width:100%;height:100%';
  ghost.append(copy);
  host.append(ghost);
  effects.get(root)?.remove();
  effects.set(root,ghost);
  const a=ghost.animate([{opacity:1,transform:'scale(1)'},{opacity:.72,transform:'scale(1.09)',offset:.28},
    {opacity:0,transform:'scale(.52)'}],{duration:Math.min(ms,160),easing:'ease-out'});
  a.oncancel=a.onfinish=()=>ghost.remove();
}

// Look for attacks on the two visible kings without asking the game engine
// for a second legal move list. Coordinates are always in White's orientation.
export function attacked(board,i) {
  const white=board[i]==='K';
  const x=i%8,y=i>>3;
  function enemy(dx,dy) {
    if(x+dx<0||x+dx>7||y+dy<0||y+dy>7)return '#';
    const p=board[i+dx+dy*8];
    return !p?'':(p===p.toLowerCase())===white?p.toLowerCase():'#';
  }
  for(const a of [-1,1]){
    if(enemy(a,white?-1:1)==='p')return true;
    for(const b of [-2,2])if(enemy(a,b)==='n'||enemy(b,a)==='n')return true;
  }
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
    if(!dx&&!dy)continue;
    for(let d=1;d<8;d++){
      const p=enemy(dx*d,dy*d);
      if(!p)continue;
      if(p==='q'||p===(dx&&dy?'b':'r')||(p==='k'&&d===1))return true;
      break;
    }
  }
  return false;
}
function paint(root) {
  if(!root.isConnected || root.matches('#customSetupBoard119,#appearancePreview,.blind84 #aboard') ||
    root.children.length<64 || !root.getClientRects().length) {
    previous.delete(root);return;
  }
  const tiles=Array.from(root.children).slice(0,64);
  const first=key(tiles[0]);
  if(!['h1','a8'].includes(first))return;
  if(first==='h1')tiles.reverse();
  const icons=tiles.map(sprite);
  const pos=tiles.map((tile,i)=>code(tile,icons[i]));
  const last=previous.get(root);
  previous.set(root,{pos,first,icons,tile:tiles[0]});
  if(!root.hasAttribute('data-board-motion'))root.dataset.boardMotion='';
  if(last && pos.every((p,i)=>p===last.pos[i]) && first===last.first &&
    tiles[0]===last.tile)return;
  if(!root.matches('#customBoard119,#customSetupBoard119')){
    for(let i=0;i<64;i++){
      const check=(pos[i]==='K'||pos[i]==='k') && attacked(pos,i);
      tiles[i].toggleAttribute('data-king-check',check);
    }
  }
  if(!last || first!==last.first)return;
  const delta=changes(last.pos,pos);
  if(!delta)return;
  const ms=duration();
  if(!ms)return;
  const drop=drops.get(root);
  drops.delete(root);
  const ground=root.matches('.under233:not(:has(:focus-visible))');
  if(delta.capture!=null)fade(root,tiles[delta.capture],last.icons[delta.capture],ms);
  if(ground)return;
  for(const {from,to} of delta.moves){
    const node=sprite(tiles[to]);
    if(!node)continue;
    const a=tiles[from].getBoundingClientRect(),b=tiles[to].getBoundingClientRect();
    const drag=drop?.from===key(tiles[from]) && performance.now()-drop.at<180;
    slide(node,drag?drop.x-b.left-b.width/2:a.left-b.left,
      drag?drop.y-b.top-b.height/2:a.top-b.top,drag?Math.min(ms,95):ms);
  }
}

const pending=new Set();
let frame;
function schedule(root) {
  pending.add(root);
  frame??=requestAnimationFrame(()=>{
    frame=null;
    for(const board of pending)paint(board);
    pending.clear();
  });
}
const watched=new WeakSet();
// A board's position does not depend on size. Watch visibility only;
// the match layout and Chessground already own all resize measurements.
const visible=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
    if(!target.isConnected)visible.unobserve(target);
    else if(isIntersecting)schedule(target);
    else previous.delete(target);
  }
});
function watch(root) {
  visible.observe(root);
  if(watched.has(root))return;
  watched.add(root);
  new MutationObserver(()=>schedule(root)).observe(root,{childList:true,subtree:true,characterData:true});
  schedule(root);
}
document.querySelectorAll(grids).forEach(watch);
new MutationObserver(records=>{
  for(const r of records)for(const n of r.addedNodes){
    if(n.nodeType!==1||n.matches('.sq,svg,path,piece,square,button,[data-at]'))continue;
    if(n.matches(grids))watch(n);
    if(n.childElementCount)n.querySelectorAll(grids).forEach(watch);
  }
}).observe(document.body,{subtree:true,childList:true});

// Click-only trainers get pointer drag. Never synthesize a drop unless the
// trainer itself marked that exact destination legal for the current source.
let hold;
function clear() {
  const h=hold;
  if(!h)return;
  hold=null;
  cancelAnimationFrame(h.frame);
  if(h.root.hasPointerCapture(h.id))h.root.releasePointerCapture(h.id);
  if(h.node){
    h.node.style.removeProperty('translate');
    h.tile.removeAttribute('data-lifted');
    h.root.removeAttribute('data-dragging');
  }
  return h;
}
window.addEventListener('pointerdown',e=>{
  if(hold||e.button!==0||!e.isPrimary||e.ctrlKey||e.shiftKey||e.defaultPrevented)return;
  const tile=e.target.closest?.(cells),root=tile?.parentElement;
  if(!root?.matches(grids)||root.matches('.dtBoard,[role=img],[aria-disabled=true],#reviewBoard,#watchBoard,#archiveBoard,#customSetupBoard119')||root.hasAttribute('data-drawing')||!sprite(tile))return;
  const custom=root.matches(clickOnly)&&!root.matches('[data-ground233]')&&tile.matches('button:enabled');
  hold={root,tile,id:e.pointerId,from:key(tile),x:e.clientX,y:e.clientY,custom};
},true);
window.addEventListener('pointermove',e=>{
  const h=hold;
  if(!h||h.id!==e.pointerId)return;
  if(!h.drag && Math.hypot(e.clientX-h.x,e.clientY-h.y)<5)return;
  h.drag=true;
  if(!h.custom)return;
  if(!h.node){
    if(!h.tile.isConnected || !h.root.isConnected)return void clear();
    try{h.root.setPointerCapture(h.id)}catch{return void clear()}
    if(h.tile.matches(legal))return void clear();
    if(!h.tile.matches(selected))h.tile.click();
    h.tile=h.root.querySelector('[data-square="'+h.from+'"]');
    if(!h.tile?.matches(selected)||!h.root.querySelector(legal))return void clear();
    h.node=sprite(h.tile);
    if(!h.node)return void clear();
    const r=h.tile.getBoundingClientRect();
    h.cx=r.left+r.width/2;h.cy=r.top+r.height/2;
    h.tile.dataset.lifted='';
    h.root.dataset.dragging='';
    h.node.getAnimations().forEach(a=>a.cancel());
  }
  h.dx=e.clientX-h.cx;h.dy=e.clientY-h.cy;
  h.frame??=requestAnimationFrame(()=>{
    h.frame=null;
    if(h===hold)h.node.style.translate=h.dx+'px '+h.dy+'px';
  });
},{capture:true,passive:true});
window.addEventListener('pointerup',e=>{
  if(hold?.id!==e.pointerId)return;
  const h=clear();
  if(!h.drag)return;
  const drop={from:h.from,x:e.clientX,y:e.clientY,at:performance.now()};
  drops.set(h.root,drop);
  if(h.node && h.tile.isConnected && h.tile.matches(selected)){
    const dest=document.elementFromPoint(drop.x,drop.y)?.closest(cells);
    if(dest?.parentElement===h.root && dest.matches(legal))dest.click();
  }
  requestAnimationFrame(()=>{
    if(drops.get(h.root)!==drop || !h.root.isConnected)return;
    const tile=h.root.querySelector('[data-square="'+h.from+'"],[data-cell="'+h.from+'"],[data-at="'+h.from+'"]');
    if(!tile||!sprite(tile)||tile.hasAttribute('data-lifted')||hold?.root===h.root)return;
    const ground=h.root.matches('.under233') && [...h.root.parentElement.querySelectorAll('.surface233')].find(n=>n.dataset.for===h.root.id);
    const piece=ground?[...ground.querySelectorAll('piece:not(.ghost)')].find(p=>p.cgKey===h.from):sprite(tile);
    const r=tile.getBoundingClientRect();
    slide(piece,drop.x-r.left-r.width/2,drop.y-r.top-r.height/2,Math.min(duration(),105));
  });
},true);
window.addEventListener('pointercancel',e=>{if(hold?.id===e.pointerId)clear()},true);
for(const event of ['blur','visit','pagehide','identityChanged'])window.addEventListener(event,clear);
