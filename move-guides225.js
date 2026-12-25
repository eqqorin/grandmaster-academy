import './board-motion.js';
// Keep tactical marks separate from the 64 playable squares. Both the
// accessible grid and Chessground use the same visual square order.
const boards = '.board,.dailyPuzzle121,.c14-board,#mateBoard,#guestBoard233,#phBoard99,#queueBoard99';
const marked = '.last,.last86,.moved,.q-last';
const index = tile => Array.prototype.indexOf.call(tile.parentElement.children,tile);
const sketches = new WeakMap();
let armed, gesture, suppressClick;

function tileAt(node) {
  const tile=node?.closest('button[data-square],[data-at]');
  const board=tile?.parentElement;
  // Study and analysis have their own saved, multicolour annotations.
  if (!board?.matches(boards) || board.matches('#board66,.st-board')) return null;
  return tile;
}
function shape([a,b]) {
  const x=a%8+.5, y=(a>>3)+.5;
  if(a===b)return '<circle cx="'+x+'" cy="'+y+'" r=".42" fill="none" stroke="#ffda19" stroke-width=".105"/>';
  const dx=b%8-a%8,dy=(b>>3)-(a>>3);
  const len=Math.hypot(dx,dy),neck=len-.48;
  return '<path transform="translate('+x+' '+y+') rotate('+Math.atan2(dy,dx)*180/Math.PI+')" '+
    'd="M.06 -.08 H'+neck+' V-.24 L'+(len-.08)+' 0 '+neck+' .24 V.08 H.06 Z"/>';
}
function paint(board,preview) {
  const lines=sketches.get(board)||[];
  const visible=preview ? lines.concat([preview]) : lines;
  const key=visible.map(pair=>pair.join('-')).join(' ');
  if (key===board.dataset.sketch) return;
  if(!key){
    delete board.dataset.sketch;
    board.parentElement?.style.removeProperty('--sketch');
    return;
  }
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" fill="#ffda19" stroke="#493005" stroke-width=".02" stroke-linejoin="round">'+
    visible.map(shape).join('')+'</svg>';
  board.parentElement?.style.setProperty('--sketch','url("data:image/svg+xml,'+encodeURIComponent(svg)+'")');
  board.dataset.sketch=key;
}
function toggle(board,start,end){
  const lines=sketches.get(board)||[];
  const match=lines.findIndex(([a,b])=>a===start && b===end);
  if(match>=0)lines.splice(match,1);
  else {
    if(lines.length>=32)lines.shift();
    lines.push([start,end]);
  }
  sketches.set(board,lines);
  paint(board);
}
function refresh(board) {
  const pair=board.querySelectorAll(':scope > :is('+marked+')');
  const state=Array.from(pair,index).join('-')+'|'+(board.firstElementChild?.dataset.square||board.firstElementChild?.dataset.at||'');
  if(board.dataset.last233!==state)clear(board);
  board.dataset.last233=state;
}
function disarm() {
  const board=gesture?.board||armed?.board;
  if (armed) {
    armed.button.setAttribute('aria-pressed','false');
    armed.button.textContent='Draw arrow';
    delete armed.board.dataset.drawing;
  }
  armed=gesture=null;
  if(board)paint(board);
}
function clear(board) {
  sketches.delete(board);
  if(gesture?.board===board || armed?.board===board)disarm();
  if(board.dataset.sketch)paint(board);
}
function reset() {
  disarm();
  document.querySelectorAll('[data-sketch]').forEach(clear);
}
function finish(board,start,end,explicit) {
  if(explicit && start===end && armed?.start==null){
    armed.start=start;
    paint(board,[start,start]);
    return;
  }
  if(!explicit && start===end && board.querySelector('.preSquare')){
    board.dispatchEvent(new Event('cancelPremove'));
    paint(board);
  }else toggle(board,start,end);
  disarm();
}
document.addEventListener('click',e=>{
  if (suppressClick?.contains(e.target) && (e.detail || e.pointerType)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    suppressClick=null;
    return;
  }
  const tile=tileAt(e.target);
  if(tile && armed?.board===tile.parentElement){
    e.preventDefault();
    e.stopImmediatePropagation();
    finish(armed.board,armed.start??index(tile),index(tile),true);
    return;
  }
  const button=e.target.closest('[data-draw-for]');
  if (!button) return;
  const board=document.getElementById(button.dataset.drawFor);
  if (!board) return;
  const cancel=armed?.button===button;
  disarm();
  if (!cancel) {
    armed={board,button};
    board.dataset.drawing='';
    button.setAttribute('aria-pressed','true');
    button.textContent='Cancel arrow';
    board.scrollIntoView({block:'nearest'});
  }
},true);
// Keep the operating system menu and the board's mouse/touch listeners
// out of a drawing gesture, including iOS compatibility events.
window.addEventListener('contextmenu',e=>{
  if(tileAt(e.target)||gesture?.board.contains(e.target)||suppressClick?.contains(e.target)){
    e.preventDefault();
    e.stopImmediatePropagation();
  }
},true);
function blockMove(e){
  if(gesture?.board.contains(e.target)||armed?.board.contains(e.target)){
    e.preventDefault();
    e.stopImmediatePropagation();
  }
}
window.addEventListener('pointerdown',e=>{
  suppressClick=null;
  const tile=tileAt(e.target);
  if(!tile || !e.isPrimary || gesture)return;
  const board=tile.parentElement;
  const explicit=armed?.board===board;
  if(e.button===0 && !explicit && !e.shiftKey && !e.ctrlKey)return clear(board);
  if(![0,2].includes(e.button))return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if(!explicit)disarm();
  suppressClick=board;
  gesture={board,id:e.pointerId,start:armed?.start??index(tile),explicit};
  try{board.setPointerCapture(e.pointerId)}catch{/* Window listeners also handle uncaptured releases. */}
},true);
function draw(e) {
  if(gesture?.id!==e.pointerId)return;
  const {board,start,explicit}=gesture;
  const tile=tileAt(document.elementFromPoint(e.clientX,e.clientY));
  const end=tile?.parentElement===board?index(tile):null;
  if(e.type==='pointermove'){
    if(gesture.end!==end){
      gesture.end=end;
      paint(board,end===null?null:[start,end]);
    }
    return;
  }
  if(end===null)return disarm();
  gesture=null;
  finish(board,start,end,explicit);
}
window.addEventListener('lostpointercapture',e=>{
  if(gesture?.id===e.pointerId && gesture.board===e.target)disarm();
},true);
window.addEventListener('pointermove',draw,true);
window.addEventListener('pointerup',draw,true);
window.addEventListener('pointercancel',e=>{if(gesture?.id===e.pointerId)disarm()},true);
window.addEventListener('keydown',e=>{if(e.key==='Escape')reset()});
for(const name of ['blur','visit','identityChanged'])window.addEventListener(name,reset);
document.addEventListener('close',e=>{
  if(e.target.contains(gesture?.board||armed?.board||null))disarm();
  if(suppressClick && !suppressClick.isConnected)suppressClick=null;
},true);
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
  // Scope non-passive listeners to boards so the rest of the page scrolls normally.
  for(const name of ['touchstart','mousedown'])
    board.addEventListener(name,blockMove,{capture:true,passive:false});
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
