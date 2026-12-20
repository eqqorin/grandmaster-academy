// Keep the piece in its original square until release. Moving the real span also
// works for canvas pieces, which lose their pixels when cloned.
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
    if (g.hover) g.hover.removeAttribute("data-drop");
    if (g.dragging) {
      g.piece.style.removeProperty("transform");
      g.tile.removeAttribute("data-lifted");
      root.removeAttribute("data-dragging");
    }
    if (root.hasPointerCapture(g.id)) root.releasePointerCapture(g.id);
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
    if (!(e.buttons & 1) || !g.piece.isConnected) return abort();
    if (!g.dragging) {
      if (!travelled(g, e)) return;
      g.dragging = true;
      g.tile.dataset.lifted = "";
      root.dataset.dragging = "";
    }
    // All geometry was measured once at pickup. No layout reads per frame.
    const dx = e.clientX - g.cx, dy = e.clientY - g.cy;
    g.piece.style.transform = "translate3d(" + dx + "px," + dy + "px,0)";
    const x = Math.floor((e.clientX - g.left) / g.size);
    const y = Math.floor((e.clientY - g.top) / g.size);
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
    const context = press(tile.dataset.square);
    if (!context) return;
    e.preventDefault();
    const index = tile.dataset.square;
    const flip = root.dataset.orientation === "true";
    const col = index.charCodeAt(0) - 97, row = 8 - Number(index[1]);
    held = {
      context, tile, id:e.pointerId, x:e.clientX, y:e.clientY,
      threshold:e.pointerType === "touch" ? 8 : 4,
      piece:context.own ? tile.querySelector(".piece-custom") : null,
      cx:rect.left + rect.width / 2, cy:rect.top + rect.height / 2,
      left:rect.left - (flip ? 7-col : col) * rect.width,
      top:rect.top - (flip ? 7-row : row) * rect.height, size:rect.width,
    };
    try { root.setPointerCapture(e.pointerId); } catch { abort(); }
    held?.piece?.getAnimations?.().forEach(a=>a.cancel());
  });
  root.addEventListener("pointermove", move);
  root.addEventListener("pointerup", e => {
    const g = held;
    if (!g || g.id !== e.pointerId) return;
    // Pointer capture retargets the event. Hit-test the actual release, even
    // for a fast flick with no intervening pointermove events.
    const hit = cell(document.elementFromPoint(e.clientX,e.clientY));
    const drag = g.dragging || travelled(g,e);
    clear();
    if (!hit || (!g.context.own && drag && hit !== g.tile)) return cancel();
    if(drag)root.dataset.dragRelease="1";
    try{release(g.context, (drag ? hit : g.tile).dataset.square);}
    finally{delete root.dataset.dragRelease;}
  });
  for (const name of ["pointercancel","lostpointercapture"])
    root.addEventListener(name,e=>{ if (held?.id === e.pointerId) abort(); });
  root.addEventListener("dragstart",e=>e.preventDefault());
  root.addEventListener("contextmenu",e=>{
    if (held) { e.preventDefault(); abort(); }
  });
  window.addEventListener("keydown",e=>{
    if (e.key === "Escape") {
      if (held) abort();
      else cancel();
    }
  });
  for (const event of ["blur","resize","identityChanged","offline","visit"])
    window.addEventListener(event,abort);
  document.addEventListener("visibilitychange",()=>{ if (document.hidden) abort(); });
  window.addEventListener("scroll",abort,{passive:true});
  return abort;
}
