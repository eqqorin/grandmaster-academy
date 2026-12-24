// Geometry in visual grid order works for either orientation, including replays.
function arrow(board, layer, start, end) {
  const key = start + '-' + end;
  if (board.dataset[layer] === key) return;
  if (start == null || end == null || start === end) {
    if (!board.hasAttribute('data-'+layer)) return;
    delete board.dataset[layer];
    board.style.removeProperty('--' + layer);
    return;
  }
  const dx = end%8 - start%8, dy = (end>>3) - (start>>3);
  const length = Math.hypot(dx,dy), x = dx/length, y = dy/length;
  const point = (along, across) => {
    const left = start%8 + .5 + along*x - across*y;
    const top = (start>>3) + .5 + along*y + across*x;
    return left*12.5 + '% ' + top*12.5 + '%';
  };
  const neck = length - .5;
  const path = [point(.08,-.075),point(neck,-.075),point(neck,-.22),
    point(length-.12,0),point(neck,.22),point(neck,.075),point(.08,.075)];
  board.style.setProperty('--'+layer,'polygon('+path.join(',')+')');
  board.dataset[layer] = key;
}
const boards = '.board,.dailyPuzzle121,.c14-board,#mateBoard,#phBoard99,#queueBoard99';
const marked = '.last,.last86,.moved,.q-last';
const index = tile => Array.prototype.indexOf.call(tile.parentElement.children,tile);
function refresh(board) {
  const pair = board.querySelectorAll(':scope > :is('+marked+')');
  // The played piece occupies the destination even for castling and promotion.
  const occupied = t => t.querySelector('.piece-custom,svg') ||
    /[♔-♟]/.test(t.textContent);
  const to = pair.length === 2 && Array.from(pair).find(occupied);
  const from = to && (to === pair[0] ? pair[1] : pair[0]);
  const old = board.dataset.trace;
  arrow(board,'trace',from ? index(from) : null,to ? index(to) : null);
  if (old !== board.dataset.trace) clear(board);
}
let armed, gesture, suppressClick;
function disarm() {
  if (armed) {
    armed.button.setAttribute('aria-pressed','false');
    armed.button.textContent='Draw arrow';
    delete armed.board.dataset.drawing;
    armed=null;
  }
  gesture=null;
}
function clear(board) {
  if (board.dataset.sketch) arrow(board,'sketch');
  if (gesture?.board===board || armed?.board===board) disarm();
}
function reset() {
  disarm();
  document.querySelectorAll('[data-sketch]').forEach(clear);
}
function tileAt(node) {
  const tile=node?.closest('button[data-square]');
  return tile?.parentElement.matches(boards) ? tile : null;
}
document.addEventListener('click',e=>{
  if (suppressClick?.contains(e.target) && e.detail) {
    e.preventDefault();
    e.stopImmediatePropagation();
    suppressClick=null;
    return;
  }
  const button=e.target.closest('[data-draw-for]');
  if (!button) return;
  const board=document.getElementById(button.dataset.drawFor);
  if (!board) return;
  const cancel=armed?.button===button;
  reset();
  if (!cancel) {
    armed={board,button};
    board.dataset.drawing='';
    button.setAttribute('aria-pressed','true');
    button.textContent='Cancel arrow';
    board.scrollIntoView({block:'nearest'});
  }
},true);
document.addEventListener('contextmenu',e=>{
  const board=tileAt(e.target)?.parentElement;
  if (board) e.preventDefault(); // Leave premove cancellation handlers intact.
});
window.addEventListener('pointerdown',e=>{
  suppressClick=null;
  const tile=tileAt(e.target);
  if (!tile || !e.isPrimary) return;
  const board=tile.parentElement;
  // Analysis and study editors own their persistent, multicolour annotations.
  if (board.matches('#board66,.st-board')) return;
  if (e.button===0 && armed?.board!==board) return clear(board);
  if (![0,2].includes(e.button)) return;
  if (e.button===2 && board.querySelector('.preSquare')) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  suppressClick=board;
  gesture={board,id:e.pointerId,start:index(tile)};
  board.setPointerCapture(e.pointerId);
},true);
function draw(e) {
  if (gesture?.id!==e.pointerId) return;
  const {board,start}=gesture;
  const tile=tileAt(document.elementFromPoint(e.clientX,e.clientY));
  arrow(board,'sketch',start,tile?.parentElement===board ? index(tile) : null);
  if (e.type==='pointerup') disarm();
}
window.addEventListener('lostpointercapture',e=>{
  if(gesture?.id===e.pointerId && gesture.board===e.target)reset();
},true);
window.addEventListener('pointermove',draw,true);
window.addEventListener('pointerup',draw,true);
window.addEventListener('pointercancel',e=>{if(gesture?.id===e.pointerId)reset()},true);
window.addEventListener('keydown',e=>{if(e.key==='Escape')reset()});
for(const name of ['blur','visit','identityChanged'])window.addEventListener(name,reset);

// Batch board rebuilds. Skip selection, clocks and drag frames.
const observer=new MutationObserver(records=>{
  const changed=new Set();
  for(const r of records){
    const t=r.target;
    if(r.type==='attributes' && !(t.matches(marked)||/\b(last|last86|moved)\b/.test(r.oldValue)))continue;
    const board=t.matches(boards)?t:t.parentElement;
    if(board?.matches(boards))changed.add(board);
  }
  for(const board of changed)refresh(board);
});
function watch(board){
  observer.observe(board,{subtree:true,childList:true,attributes:true,attributeFilter:['class'],attributeOldValue:true});
  refresh(board);
}
document.querySelectorAll(boards).forEach(watch);
new MutationObserver(records=>{
  for(const r of records)for(const node of r.addedNodes){
    if(node.nodeType!==1 || node.matches('.sq,[data-at],button[data-square],svg,path'))continue;
    if(node.matches(boards))watch(node);
    else if(node.childElementCount)node.querySelectorAll(boards).forEach(watch);
  }
}).observe(document.body,{subtree:true,childList:true});
