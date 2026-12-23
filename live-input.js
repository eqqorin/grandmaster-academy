// Preserve live clocks, taps and premoves while the shared layer follows the pointer.
// Fall back to translating the original piece if the layer is unavailable.
export function liveInput(root, { press, release, cancel }) {
  if (!window.PointerEvent) return () => {};
  let held = null;

  function cell(node) {
    const tile = node?.closest(".sq[data-square]");
    return tile?.parentElement === root ? tile : null;
  }
  function clear() {
    const g = held;
    if (!g) return;
    held = null;
    if(g.frame)cancelAnimationFrame(g.frame);
    window.removeEventListener("pointermove",move,true);
    window.removeEventListener("pointerup",up,true);
    window.removeEventListener("pointercancel",cancelled,true);
    if (g.hover) g.hover.removeAttribute("data-drop");
    if (g.dragging) {
      if(g.ghost)g.ghost.remove();
      else g.piece.style.removeProperty("transform");
      g.tile.removeAttribute("data-lifted");
      root.removeAttribute("data-dragging");
    }
    try {
      if (root.hasPointerCapture?.(g.id)) root.releasePointerCapture(g.id);
    } catch { /* A lost pointer can already have been removed by the browser. */ }
  }
  function abort() {
    if (!held) return;
    clear();
    cancel();
  }
  function travelled(g, e) {
    return (e.clientX - g.x) ** 2 + (e.clientY - g.y) ** 2 >= g.threshold ** 2;
  }
  function move(e) {
    const g = held;
    if (!g || g.id !== e.pointerId || !g.piece) return;
    // Some touch drivers report buttons=0 between touchstart and touchend.
    // Only a mouse needs this extra guard against lost button releases.
    if ((e.pointerType==="mouse" && !(e.buttons & 1)) || !g.piece.isConnected) return abort();
    if (!g.dragging) {
      if (!travelled(g, e)) return;
      g.dragging = true;
      g.ghost=window.academyLift?.(g.tile);
      g.tile.dataset.lifted = "";
      root.dataset.dragging = "";
    }
    // Draw the first change immediately. Coalesce subsequent stylus or touch
    // events into a single transform per display frame. Release uses its own hit.
    g.clientX=e.clientX;g.clientY=e.clientY;
    if(!g.drawn){g.drawn=true;render(g);return}
    if(!g.frame)g.frame=requestAnimationFrame(()=>{g.frame=0;if(held===g)render(g)});
  }
  function render(g){
    const e=g;
    // All geometry was measured once at pickup. No layout reads per frame.
    const dx = e.clientX - g.cx, dy = e.clientY - g.cy - g.lift;
    if(g.ghost)g.ghost.move(e.clientX,e.clientY-g.lift);
    else g.piece.style.transform = "translate3d(" + dx + "px," + dy + "px,0)";
    const x = Math.floor((e.clientX - g.left) / g.size);
    const y = Math.floor((e.clientY - g.top) / g.height);
    const over = x >= 0 && x < 8 && y >= 0 && y < 8 ? root.children[y * 8 + x] : null;
    if (over !== g.hover) {
      g.hover?.removeAttribute("data-drop");
      if (over && over !== g.tile) over.dataset.drop = "";
      g.hover = over;
    }
  }
  root.addEventListener("pointerdown", e => {
    if (held || !e.isPrimary || e.button !== 0 || (e.pointerType === "mouse" && e.ctrlKey)) return;
    const tile = cell(e.target);
    if (!tile) return;
    const rect = tile.getBoundingClientRect();
    // Read the board before press() highlights the legal targets. Measuring
    // after those writes would flush style and layout on every pickup.
    // Fractional grids can assign different subpixel sizes to adjacent cells.
    // Measure the complete playing area once, for either board orientation.
    const first=root.firstElementChild.getBoundingClientRect();
    const last=root.lastElementChild.getBoundingClientRect();
    const context = press(tile.dataset.square);
    if (!context) return;
    e.preventDefault();
    held = {
      context, tile, id:e.pointerId, x:e.clientX, y:e.clientY,
      threshold:e.pointerType === "touch" ? 8 : 4,
      lift:e.pointerType === "touch" ? Math.min(32,rect.height*.62) : 0,
      piece:context.own ? tile.querySelector(".piece-custom,svg,canvas,img") || tile : null,
      cx:rect.left + rect.width / 2, cy:rect.top + rect.height / 2,
      left:first.left, top:first.top, size:(last.right-first.left)/8, height:(last.bottom-first.top)/8,
    };
    // Handle release in the window even if pointer capture is unavailable.
    // Scope these listeners to a single gesture and its exact pointer ID.
    window.addEventListener("pointermove",move,{capture:true,passive:true});
    window.addEventListener("pointerup",up,true);
    window.addEventListener("pointercancel",cancelled,true);
    try { root.setPointerCapture(e.pointerId); } catch { /* Window fallback. */ }
    held?.piece?.getAnimations?.().forEach(a=>a.cancel());
  });
  function up(e) {
    const g = held;
    if (!g || g.id !== e.pointerId) return;
    if(g.dragging&&(!g.piece.isConnected||!root.contains(g.piece)))return abort();
    // Pointer capture retargets the event. Hit-test the actual release, even
    // for a fast flick with no intervening pointermove events.
    const hit = cell(document.elementFromPoint(e.clientX,e.clientY));
    const drag = g.dragging || travelled(g,e);
    clear();
    if (e.button!==0 || !hit || (!g.context.own && drag && hit !== g.tile)) return cancel();
    if(drag)root.dataset.dragRelease="1";
    try{release(g.context, (drag ? hit : g.tile).dataset.square);}
    finally{delete root.dataset.dragRelease;}
  }
  function cancelled(e) {
    if (held?.id===e.pointerId) abort();
  }
  root.addEventListener("lostpointercapture",e=>{
    // Implicit touch capture may be transferred from the square to its board.
    if(e.target===root)cancelled(e);
  });
  root.addEventListener("dragstart",e=>e.preventDefault());
  root.addEventListener("contextmenu",e=>{
    if (held) { e.preventDefault(); if (!held.lift) abort(); }
  });
  window.addEventListener("keydown",e=>{
    if (e.key === "Escape") {
      if (held) abort();
      else cancel();
    }
  });
  for (const event of ["blur","identityChanged","offline","visit","pagehide"])
    window.addEventListener(event,abort);
  document.addEventListener("visibilitychange",()=>{ if (document.hidden) abort(); });
  function layoutChanged() {
    if(!held)return;
    const r=held.tile.getBoundingClientRect();
    if(Math.abs(r.left+r.width/2-held.cx)>1 || Math.abs(r.top+r.height/2-held.cy)>1 ||
        Math.abs(r.width-held.size)>1 || Math.abs(r.height-held.height)>1)abort();
  }
  for(const name of ["resize","scroll"])window.addEventListener(name,layoutChanged,{passive:true});
  return abort;
}
