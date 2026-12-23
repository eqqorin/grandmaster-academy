// Boards opt in with a live chess.js position. The board still owns moves,
// promotions, scoring and persistence. A drag never edits its position directly.
(() => {
  const bindings=new WeakMap();
  let held=null, suppress=null;
  const square=(root,name)=>root.querySelector('[data-square="'+name+'"]');
  const duration=()=>window.academyEco||matchMedia("(prefers-reduced-motion: reduce)").matches
    ? 0 : Number(document.getElementById("motion85")?.value ?? 100);
  function hit(root,x,y){
    const tile=document.elementFromPoint(x,y)?.closest("button[data-square]");
    return tile?.parentElement===root&&!tile.disabled?tile:null;
  }
  // Use a separate, pointer-transparent layer above clipped grids and modal
  // dialogs. Keep the original piece mounted, including canvas-based themes.
  function lift(tile){
    const rect=tile.getBoundingClientRect();
    const source=tile.querySelector(".piece-custom,svg,canvas,img");
    const glyph=source||Array.from(tile.childNodes).find(n=>n.nodeType===3&&n.textContent.trim());
    if(!glyph)return null;
    const ghost=document.createElement("div");
    ghost.className="academy-drag-piece";
    ghost.setAttribute("aria-hidden","true");
    ghost.style.width=rect.width+"px";
    ghost.style.height=rect.height+"px";
    const style=getComputedStyle(source||tile);
    ghost.style.font=style.font;
    ghost.style.color=style.color;
    const copy=glyph.cloneNode(true);
    ghost.append(copy);
    const canvases=ghost.querySelectorAll("canvas");
    tile.querySelectorAll("canvas").forEach((c,i)=>canvases[i]?.getContext("2d")?.drawImage(c,0,0));
    if(source){
      copy.removeAttribute("class");
      copy.style.cssText="";
    }
    if(ghost.showPopover)ghost.popover="manual";
    (tile.closest("dialog[open]")||document.body).append(ghost);
    ghost.showPopover?.();
    tile.setAttribute("data-drag-source","");
    return {
      move(x,y){
        ghost.style.transform="translate3d("+(x-rect.width/2)+"px,"+(y-rect.height/2)+"px,0)";
      },
      remove(){
        ghost.remove();
        tile.removeAttribute("data-drag-source");
      }
    };
  }
  // Live boards have their own press/release logic for clocks and premoves.
  window.academyLift=lift;
  function animate(root,previous,binding){
    if(!previous||previous.fen===binding.fen||root.dataset.dragRelease||!duration())return;
    const last=binding.game.history({verbose:true}).at(-1);
    if(!last||last.before!==previous.fen||last.after!==binding.fen)return;
    requestAnimationFrame(()=>{
      if(bindings.get(root)!==binding||!root.isConnected||root.hasAttribute("data-dragging"))return;
      const a=square(root,last.from), b=square(root,last.to);
      const piece=b?.querySelector(".piece-custom,svg,canvas,img");
      if(!a||!piece)return;
      const start=a.getBoundingClientRect(), end=b.getBoundingClientRect();
      if(!start.width)return;
      const frame=piece.animate?.([{translate:(start.left-end.left)+"px "+(start.top-end.top)+"px"},{translate:"0 0"}],
        {duration:duration(),easing:"ease-out"});
      if(frame){
        b.classList.add("academy-moving");
        frame.onfinish=frame.oncancel=()=>b.classList.remove("academy-moving");
      }
    });
  }
  window.academyDrag=(root,game,selected,enabled=()=>true)=>{
    if(held?.root===root)cancel();
    const previous=bindings.get(root);
    if(!game){
      bindings.delete(root);
      root.removeAttribute("data-move-board");
      return;
    }
    const binding={game,selected,enabled,fen:game.fen()};
    bindings.set(root,binding);
    root.setAttribute("data-move-board","");
    if(root.id!=="studyBoard")animate(root,previous,binding);
  };
  const active=g=>g.tile.isConnected&&bindings.get(g.root)===g.binding&&
    g.binding.enabled()&&g.binding.game.fen()===g.binding.fen&&
    !g.root.closest("[inert], [hidden], .hidden")&&g.root.getClientRects().length;
  function cancel(){
    const g=held;
    if(!g)return;
    held=null;
    if(g.frame)cancelAnimationFrame(g.frame);
    g.ghost?.remove();
    g.over?.removeAttribute("data-drop");
    g.root.removeAttribute("data-dragging");
    for(const tile of g.marked)tile.removeAttribute("data-drag-target");
    if(g.root.hasPointerCapture?.(g.id))g.root.releasePointerCapture(g.id);
    if(g.drag)suppress=g.root;
  }
  function moved(g,e){
    return Math.hypot(e.clientX-g.x,e.clientY-g.y)>=(g.touch?8:4);
  }
  function draw(g){
    g.frame=0;
    if(!g.tile.isConnected||g.tile.parentElement!==g.root)return cancel();
    g.ghost.move(g.cx,g.cy-g.offset);
    const over=hit(g.root,g.cx,g.cy);
    if(over!==g.over){
      g.over?.removeAttribute("data-drop");
      over?.setAttribute("data-drop","");
      g.over=over;
    }
  }
  document.addEventListener("pointerdown",e=>{
    if(!e.isPrimary||e.button!==0||e.ctrlKey||held)return;
    suppress=null;
    const tile=e.target.closest("button[data-square]");
    const root=tile?.parentElement,binding=bindings.get(root);
    if(!binding||tile.disabled||!binding.enabled())return;
    const from=tile.dataset.square,game=binding.game;
    if(game.get(from)?.color!==game.turn())return;
    held={root,tile,binding,from,id:e.pointerId,x:e.clientX,y:e.clientY,
      touch:e.pointerType==="touch",marked:[]};
  },true);
  window.addEventListener("pointermove",e=>{
    const g=held;
    if(!g||e.pointerId!==g.id)return;
    if(e.pointerType==="mouse"&&!(e.buttons&1))return cancel();
    g.cx=e.clientX;g.cy=e.clientY;
    if(!g.drag){
      if(!moved(g,e))return;
      if(!active(g))return cancel();
      g.drag=true;
      const height=g.tile.getBoundingClientRect().height;
      g.offset=g.touch?Math.min(32,height*.6):0;
      g.tile.querySelector(".piece-custom,svg")?.getAnimations?.().forEach(a=>a.cancel());
      g.ghost=lift(g.tile);
      if(!g.ghost)return cancel();
      g.root.setAttribute("data-dragging","");
      try{g.root.setPointerCapture(g.id)}catch{}
      for(const to of new Set(g.binding.game.moves({square:g.from,verbose:true}).map(m=>m.to))){
        const target=square(g.root,to);
        if(target){target.setAttribute("data-drag-target","");g.marked.push(target)}
      }
      draw(g);
    }else if(!g.frame)g.frame=requestAnimationFrame(()=>draw(g));
  },{capture:true,passive:true});
  window.addEventListener("pointerup",e=>{
    const g=held;
    if(!g||g.id!==e.pointerId)return;
    if(!g.drag&&!moved(g,e))return cancel();
    g.drag=true;
    const to=hit(g.root,e.clientX,e.clientY)?.dataset.square;
    cancel();
    if(e.button!==0||!to||!active(g)||to===g.from)return;
    const {root,binding,from}=g;
    if(!binding.game.moves({square:from,verbose:true}).some(m=>m.to===to))return;
    root.dataset.dragRelease="1";
    try{
      // Some renderers rebuild all 64 buttons when selecting a source.
      if(binding.selected()!==from)g.tile.click();
      const next=bindings.get(root);
      if(next?.selected()===from&&next.enabled()&&next.game.fen()===binding.fen)
        square(root,to)?.click();
    }finally{delete root.dataset.dragRelease}
  },true);
  document.addEventListener("click",e=>{
    if(suppress&&e.detail&&suppress.contains(e.target)){
      suppress=null;e.preventDefault();e.stopImmediatePropagation();
    }
  },true);
  document.addEventListener("dragstart",e=>{
    if(e.target.closest("[data-move-board]"))e.preventDefault();
  },true);
  window.addEventListener("pointercancel",e=>{if(held&&e.pointerId===held.id)cancel()},true);
  window.addEventListener("lostpointercapture",e=>{
    if(held&&e.pointerId===held.id&&e.target===held.root)cancel();
  },true);
  window.addEventListener("keydown",e=>{if(e.key==="Escape")cancel()},true);
  for(const event of ["blur","pagehide","visit","identityChanged","resize","offline"])
    window.addEventListener(event,cancel);
  document.addEventListener("visibilitychange",cancel);
  document.addEventListener("close",e=>{if(held&&e.target.contains(held.root))cancel()},true);
})();
