// A separate grip keeps the board's 64 children, square gestures and hit
// testing intact. The same script also runs on the standalone daily puzzle.
(()=>{
  const selector=".board:not(#appearancePreview,#preview79,#mentorBoard80),#board.dailyPuzzle121,#phBoard99,#pa97board,#queueBoard99,#raceBoard99";
  const storage="gm-board-size123", html=document.documentElement;
  const layouts=new WeakMap(), active=new Set();
  let preferred=0, drag=null;
  try{
    const saved=Number(localStorage.getItem(storage));
    if(Number.isInteger(saved)&&saved>=160&&saved<=960)preferred=saved;
  }catch{}

  function apply(size){
    preferred=size;
    if(size)html.style.setProperty("--boardSize123",size+"px");
    else html.style.removeProperty("--boardSize123");
    html.toggleAttribute("data-sized123",!!size);
  }
  apply(preferred);
  function save(){
    try{
      if(preferred)localStorage.setItem(storage,String(preferred));
      else localStorage.removeItem(storage);
    }catch{/* The current page still supports resizing without storage. */}
  }
  function bounds(box){
    const layout=box.closest(".layout");
    const wide=layout&&layout.matches("#lab .layout,#arena .layout,#match,#train .layout,#catalogtrain .layout,#workbench66")&&
      box.parentElement===layout.firstElementChild&&innerWidth>=981&&!document.body.dataset.focus84;
    const review=box.closest(".layout70");
    const width=review?review.clientWidth-(innerWidth>800?379:0)-(box.closest(".wide71")?0:29):
      Math.max(box.clientWidth,wide?layout.clientWidth-434:0);
    const focus=document.body.dataset.focus84;
    const height=innerHeight-(focus?(innerHeight<=550&&innerWidth>innerHeight?130:238):72);
    const max=Math.max(160,Math.min(960,width,Math.max(focus?180:240,height)));
    return {min:Math.min(232,Math.max(160,Math.floor(max*.65))),max:Math.floor(max)};
  }
  function measure(item){
    const {board,box,bar,grip}=item;
    const width=Math.round(board.getBoundingClientRect().width);
    const hide=width<1||board.childElementCount<64;
    if(bar.hidden!==hide)bar.hidden=hide;
    if(hide)return;
    const {min,max}=bounds(box);
    if(bar.style.width!==width+"px")bar.style.width=width+"px";
    grip.setAttribute("aria-valuemin",Math.min(min,width));
    grip.setAttribute("aria-valuemax",Math.max(max,width));
    grip.setAttribute("aria-valuenow",width);
    grip.setAttribute("aria-valuetext",width+" pixels");
    bar.dataset.size=width+" px";
  }
  // Showing a grip changes its wrapper's height. Write outside the observer
  // cycle so WebKit can finish reporting all board and wrapper sizes first.
  const pending=new Set();
  let frame=0;
  function schedule(item){
    if(!item||!item.board.isConnected)return;
    pending.add(item);
    if(!frame)frame=requestAnimationFrame(()=>{
      frame=0;
      for(const change of pending){
        if(change.board.isConnected&&change.box.contains(change.board))measure(change);
      }
      pending.clear();
    });
  }
  const observer=new ResizeObserver(entries=>{
    for(const {target} of entries)schedule(layouts.get(target));
  });
  function set(item,value,limits=bounds(item.box)){
    const size=Math.max(limits.min,Math.min(limits.max,Math.round(value)));
    if(size!==preferred)apply(size);
  }
  function draw(){
    if(!drag)return;
    const {item,start,dx,dy,limits}=drag;
    drag.frame=0;
    set(item,start+(Math.abs(dx)>Math.abs(dy)?dx:dy),limits);
    if(item.board.isConnected)measure(item);
  }
  function move(e){
    if(!drag||e.pointerId!==drag.id)return;
    drag.dx=e.clientX-drag.x;
    drag.dy=e.clientY-drag.y;
    if(!drag.changed&&Math.max(Math.abs(drag.dx),Math.abs(drag.dy))<3)return;
    drag.changed=true;
    if(!drag.frame)drag.frame=requestAnimationFrame(draw);
  }
  function end(cancel){
    if(!drag)return;
    const {item,original,id,frame,changed}=drag;
    cancelAnimationFrame(frame);
    if(cancel)apply(original);
    else if(changed){draw();save()}
    drag=null;
    item.bar.classList.remove("drag123");
    html.removeAttribute("data-resizing123");
    // draw() committed the final handle position. Cancel restores it here.
    if(cancel&&item.board.isConnected)measure(item);
    if(item.grip.hasPointerCapture(id))item.grip.releasePointerCapture(id);
  }
  const cancel=()=>end(true);
  window.addEventListener("blur",cancel);
  window.addEventListener("visit",cancel);
  window.addEventListener("resize",cancel);
  document.addEventListener("visibilitychange",cancel);
  function detach(item){
    observer.unobserve(item.board);observer.unobserve(item.box);
    active.delete(item);pending.delete(item);
    if(layouts.get(item.board)===item)layouts.delete(item.board);
    layouts.delete(item.box);
    if(drag?.item===item)cancel();
    if(item.box.isConnected&&!item.box.contains(item.board))item.bar.remove();
    // A parked view may return. Remove its stale grip so mount observes it again.
    if(!item.box.isConnected&&item.box.contains(item.board)&&item.box.parentNode){
      const surface=item.board.closest(".position70,.surface119")||item.board;
      item.box.replaceWith(surface);
    }
  }
  function mount(board){
    if(!board.isConnected||board.closest("button,a")||board.hidden)return;
    // These wrappers contain coordinate-aligned overlays (arrows and promotion).
    const surface=board.closest(".position70,.surface119")||board;
    if(surface.parentElement?.classList.contains("resizeBox123"))return;
    const previous=layouts.get(board);
    if(previous)detach(previous);
    const box=document.createElement("div");
    box.className="resizeBox123";
    const bar=document.createElement("div");
    bar.hidden=true;
    bar.className="resizeBar123";
    const grip=document.createElement("span");
    grip.className="resizeGrip123";
    grip.setAttribute("role","slider");
    grip.tabIndex=0;
    grip.setAttribute("aria-label","Board size");
    grip.setAttribute("aria-description","Drag to resize. Use arrow keys to adjust or 0 to reset.");
    grip.title="Drag to resize the board · Arrow keys to adjust · 0 to reset";
    const reset=document.createElement("span");
    reset.className="resizeReset123";
    reset.setAttribute("role","button");
    reset.tabIndex=0;
    reset.textContent="Reset size";
    reset.setAttribute("aria-label","Reset board size");
    reset.onclick=()=>{
      if(drag)return;
      apply(0);save();measure(item);grip.focus({preventScroll:true});
    };
    reset.onkeydown=e=>{
      if(!["Enter"," "].includes(e.key))return;
      e.preventDefault();e.stopPropagation();reset.click();
    };
    const item={board,box,bar,grip};
    grip.onkeydown=e=>{
      if(e.altKey||e.metaKey||e.ctrlKey)return;
      const step=e.shiftKey?32:8;
      const size=Math.round(board.getBoundingClientRect().width);
      const limits=bounds(box);
      const next={ArrowLeft:size-step,ArrowDown:size-step,ArrowUp:size+step,ArrowRight:size+step,
        Home:limits.min,End:limits.max,"-":size-step,"+":size+step,"0":0}[e.key];
      if(typeof next!=="number"&&!(drag&&e.key==="Escape"))return;
      e.preventDefault();e.stopPropagation();
      if(drag){if(e.key==="Escape")cancel();return}
      if(!next)reset.click();
      else{set(item,next,limits);save();measure(item)}
    };
    grip.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0||drag||board.hasAttribute("data-dragging"))return;
      e.preventDefault();e.stopPropagation();
      grip.focus({preventScroll:true});
      grip.setPointerCapture(e.pointerId);
      drag={item,id:e.pointerId,x:e.clientX,y:e.clientY,start:board.getBoundingClientRect().width,
        original:preferred,limits:bounds(box),dx:0,dy:0,frame:0,changed:false};
      bar.classList.add("drag123");
      html.setAttribute("data-resizing123","");
    };
    grip.onpointermove=move;
    grip.onpointerup=e=>{if(e.pointerId===drag?.id){move(e);end(false)}};
    grip.onpointercancel=grip.onlostpointercapture=e=>{if(e.pointerId===drag?.id)cancel()};
    grip.ondblclick=()=>reset.click();
    surface.before(box);
    box.append(surface,bar);
    bar.append(reset,grip);
    surface.classList.add("resizeSurface123");
    layouts.set(board,item);layouts.set(box,item);active.add(item);
    observer.observe(board);observer.observe(box);
  }
  function scan(root){
    if(root.matches?.(selector))mount(root);
    root.querySelectorAll(selector).forEach(mount);
  }
  scan(document);
  new MutationObserver(records=>{
    for(const {target,addedNodes} of records){
      if(target.matches(selector)){
        if(!target.hidden&&!target.closest(".resizeBox123"))mount(target);
        const item=layouts.get(target);
        if(item&&item.bar.hidden!==(target.childElementCount<64))schedule(item);
        continue;
      }
      if(target.closest(".sq,.resizeBar123"))continue;
      for(const n of addedNodes)if(n.nodeType===1&&!n.matches("svg,.sq,.resizeBox123"))scan(n);
    }
    // A dialog/study may replace the entire board. ResizeObserver retains
    // observed elements until unobserved; release detached boards and wrappers.
    for(const item of active)if(!item.board.isConnected||!item.box.isConnected||!item.box.contains(item.board))detach(item);
    if(drag&&!drag.item.grip.isConnected)cancel();
  }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
})();
