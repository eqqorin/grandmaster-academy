// The public preview stays light until a visitor opens a training destination.
(() => {
  const el=id=>document.getElementById(id), root=el('landing86');
  let params=new URLSearchParams(location.search);
  // Accept only first-party study destinations. Never store a URL or an identifier.
  if(!location.hash&&params.size===1&&["coach","due","weekly","family","league","emails"].includes(params.get("learning"))){
    try{sessionStorage.setItem("learning265",JSON.stringify({name:params.get("learning"),until:Date.now()+1800000}))}catch{}
    if(!window.academyLocalProfile||window.academyLocalProfile==="guest"){
      params=new URLSearchParams({account:"1"});
      history.replaceState(history.state,"","?account=1");
    }
  }
  // A short-lived, same-tab intent survives email or OAuth callbacks without an open redirect.
  if(params.get("next")==="gameReview"&&(params.has("account")||params.has("join"))&&!location.hash){
    try{sessionStorage.setItem("reviewIntent264",String(Date.now()+30*60*1000))}catch{}
  }
  const fragment=new URLSearchParams(location.hash.slice(1));
  // Route by known app destinations. Social apps add arbitrary tracking parameters.
  const reserved=["account","join","go","play","study","puzzle","lesson","player","friend","pick","daily",
    "rescue","exhibition","code","error","error_description","access_token","refresh_token","token_hash","type"];
  // Older video links should follow the normal Puzzles flow after sign-in.
  // Keep sign-in callbacks and invitations intact, even when they include a go parameter.
  if(!location.hash && params.getAll("go").length===1 && ["sprint","youtube"].includes(params.get("go")) &&
     !params.has("race") && !reserved.some(key=>key!=="go" && params.has(key))){
    params=new URLSearchParams({go:"lab"});
    history.replaceState(history.state,"","?"+params);
  }
  if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(()=>{});
  const member=window.academyLocalProfile && window.academyLocalProfile!=="guest";

  if(params.size===1 && params.get("go")==="support" && !location.hash && !member){
    history.replaceState(history.state,"",location.pathname);
    params.delete("go");
    if(window.openSupport291)window.openSupport291();
    else window.addEventListener("load",()=>window.openSupport291?.(),{once:true});
  }
  const protectedLink=reserved.some(k=>params.has(k)||fragment.has(k));
  // Preserve stylesheet order. Public visits never request private route CSS.
  let styling;
  function prepareStyles(){
    return styling ??= Promise.all([typeof cascade324==='undefined'?null:cascade324,...Array.from(document.querySelectorAll('template[data-member-style]'),slot=>
      new Promise(resolve=>{
        const link=slot.content.firstElementChild;
        link.onload=link.onerror=resolve;
        slot.replaceWith(link);
      })
    )]);
  }
  // Warm the module without evaluating it before the member cascade is ready.
  function warmAccount285(){
    if(document.querySelector('link[data-warm285]'))return;
    const link=document.createElement('link');
    link.rel='modulepreload';link.href='./account.js?v=220';link.dataset.warm285='1';
    document.head.append(link);
  }
  for(const button of root.querySelectorAll('[data-auth]')){
    for(const event of ['focus','pointerenter','pointerdown'])
      button.addEventListener(event,warmAccount285,{once:true});
  }
  // A missing stylesheet load/error event must not hold an installed
  // member at the opening screen forever. Keep the links attached in
  // cascade order. Account and membership checks still run as usual.
  async function startupStyles329(){
    const styles=prepareStyles();
    if(!member || !window.academySession108?.installed)return styles;
    let timer;
    try{
      await Promise.race([styles,new Promise(resolve=>{
        timer=setTimeout(resolve,3000);
      })]);
    }finally{clearTimeout(timer)}
  }
  let loading;
  function loadAccount(){
    return loading ??= startupStyles329().then(()=>import("./account.js?v=220")).catch(error=>{
      if(member)throw error;
      const notice=document.createElement("p");
      notice.textContent="Could not load sign-in. Reload to try again.";
      notice.setAttribute("role","alert");
      const retry=document.createElement('button');
      retry.type='button';retry.textContent='Reload sign-in';retry.onclick=()=>location.reload();
      notice.append(' ',retry);root.prepend(notice);retry.focus();
      throw error;
    });
  }
  if(member){
    // Never paint private routes while the session is unverified. The
    // account status moves into a detached view before feature scripts load.
    const panel=document.createElement("aside");
    panel.id="startup234";
    panel.innerHTML=`<strong>GM Academy</strong>
      <p role="status">Opening your Academy…</p>
      <button type="button" hidden>Try again</button>`;
    const message=panel.querySelector("p"),retry=panel.querySelector("button");
    const installed=window.academySession108?.installed===true;
    retry.onclick=async()=>{
      if(!installed || !navigator.serviceWorker || location.hash || location.search)
        return location.reload();
      retry.disabled=true;
      message.textContent="Checking for an app update…";
      let timer;
      try{
        await Promise.race([
          navigator.serviceWorker.getRegistration().then(reg=>reg?.update()),
          new Promise(resolve=>{timer=setTimeout(resolve,2000)})
        ]);
      }catch{/* A reload can still use the installed copy. */}
      finally{clearTimeout(timer)}
      if(panel.isConnected && !panel.hidden && document.body.classList.contains('locked81'))
        location.reload();
      else retry.disabled=false;
    };
    root.replaceWith(panel);
    document.body.classList.remove("visit86");
    const previousWorker=navigator.serviceWorker?.controller;
    const slow=setTimeout(()=>{
      // A v233 worker can answer the first import with the old validator.
      // Retry only a failed plain launch after that worker has been replaced.
      if(previousWorker && navigator.serviceWorker.controller!==previousWorker &&
        !location.search && !location.hash && document.querySelector("#checking220 #retry81:not([hidden])"))
        return location.reload();
      const stage=window.academyViews ? (document.getElementById("checking220") ?
        "Restoring your progress" : "Starting the board") :
        document.getElementById("checking220") ? "Checking your account" : "Loading sign-in files";
      message.textContent=installed ? stage+" is taking longer than usual. Try again to check for an update." :
        "This is taking longer than usual. Check your connection or try again.";
      retry.hidden=false;
    },8000);
    function failed(event){
      clearTimeout(slow);
      message.textContent="The Academy couldn’t open. Check your connection and try again.";
      if(event?.detail instanceof HTMLElement)retry.replaceWith(event.detail);
      else retry.hidden=false;
    }
    window.addEventListener("startupFailed234",failed,{once:true});
    window.addEventListener("academyReady",()=>{
      clearTimeout(slow);
      panel.remove();
      window.removeEventListener("startupFailed234",failed);
    },{once:true});
    loadAccount().catch(()=>failed());
    return;
  }
  root.querySelectorAll("[data-auth]").forEach(button=>{
    // Account initialization replaces onclick. Keep the link on this page on subsequent opens too.
    if(button.matches("a"))button.addEventListener("click",event=>event.preventDefault());
    button.onclick=async()=>{
      await loadAccount();
      window.openAccess90(button.dataset.auth==="join");
    };
  });
  const guestRoute=!location.hash && params.size===1 && params.get("go");
  if(guestRoute==="lab")return location.replace("/puzzle/");
  if(protectedLink && !["arena","library","catalog"].includes(guestRoute) &&
     !/^opening-(0|1|2|6|8|9|17|21)-[wb]$/.test(guestRoute))loadAccount();
  window.addEventListener("hashchange",()=>{
    if(!loading && /(?:access_token|error)=/.test(location.hash))location.reload();
  });
  const {t,label,refresh}=window.publicLocale90;
  const node=(tag,value,cls)=>{
    const item=document.createElement(tag);
    if(value)item.textContent=value;
    if(cls)item.className=cls;
    return item;
  };
  // Route preview shortcuts without loading the member application.
  root.addEventListener("click",event=>{
    const btn=event.target.closest("[data-visit],[data-practice]");
    if(!btn)return;
    btn.closest("dialog")?.close();
    if(btn.dataset.practice==="lab")return location.assign("/puzzle/");
    const section=el(btn.dataset.visit);
    section.focus({preventScroll:true});
    section.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"start"});
  });
  const kind="KQRBNPkqrbnp";
  const file="hgfedcba";
  // All diagrams are fixed examples. Keep board orientation independent of text direction.
  function fill(board,fen,move,black,coords=true,decorate=null){
    const position=fen.replaceAll("/","").replace(/\d/g,d=>".".repeat(+d));
    const cells=document.createDocumentFragment();
    const icons=new Map();
    for(let i=0;i<64;i++){
      const j=black?63-i:i,p=position[j],square="abcdefgh"[j%8]+(8-Math.floor(j/8));
      const cell=node("div");
      cell.dataset.at=square;
      if((i%8+Math.floor(i/8))%2)cell.className="dark86";
      if(move.includes(square))cell.classList.add("last86");
      if(p!=="."){
        if(!icons.has(p))icons.set(p,window.academyPiece(kind.indexOf(p)));
        cell.append(icons.get(p).cloneNode(true));
      }
      if(coords&&(i%8===0||i>=56)){
        const c=node("span");
        if(i%8===0)c.dataset.rank=square[1];
        if(i>=56)c.dataset.file=square[0];
        cell.append(c);
      }
      if(decorate)decorate(cell,position[j],square);
      cells.append(cell);
    }
    board.replaceChildren(cells);
  }
  // A short, legal miniature. Move the same SVG from square to square.
  const moves90=[["e2e4","1. e4"],["e7e5","1… e5"],["d1h5","2. Qh5"],["b8c6","2… Nc6"],["f1c4","3. Bc4"],["g8f6","3… Nf6"],["h5f7","4. Qxf7#"]];
  const film=el("filmBoard90"),motion=el("motion90"),line=root.querySelector(".line90");
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const renderTable=window.academyReplayTable?.(film,el("view93"),reduced);
  let step=0,paused=false,visible=!window.IntersectionObserver,timer;
  moves90.forEach(()=>line.append(node("i")));
  const at=s=>film.querySelector('[data-at="'+s+'"]');
  function describe(){
    motion.dataset.playing=String(!paused);
    label(motion,paused?"resume":"pause");
    const mate=step===moves90.length;
    film.classList.toggle("mate90",mate);
    el("move90").textContent=mate?t("mate")+" · Qxf7#":step?moves90[step-1][1]:"Start";
    film.setAttribute("aria-label",moves90.slice(0,step).map(x=>x[1]).join(" ")+(mate?" · "+t("mate"):"")||"Chess");
    [...line.children].forEach((e,i)=>e.classList.toggle("done90",i<step));
  }
  function schedule(){
    clearTimeout(timer);
    if(replayReady&&!paused&&visible&&!document.hidden&&!document.querySelector("dialog[open]"))timer=setTimeout(tick,step===moves90.length?2500:step===6?1350:1000);
  }
  function tick(jump=false){
    if(step===moves90.length)start(0);
    const [uci]=moves90[step++];
    const from=at(uci.slice(0,2)),to=at(uci.slice(2)),piece=from.querySelector('svg');
    film.querySelectorAll(".last86").forEach(e=>e.classList.remove("last86"));
    from.classList.add("last86");to.classList.add("last86");
    to.querySelector("svg")?.remove();
    to.prepend(piece);
    if(!jump&&!reduced.matches&&piece.animate&&!film.parentElement.classList.contains("depth93")){
      const x=from.offsetLeft-to.offsetLeft,y=from.offsetTop-to.offsetTop;
      piece.animate([{transform:'translate('+x+'px,'+y+'px)',zIndex:3},{transform:'translate(0,0)',zIndex:3}],{duration:340,easing:'cubic-bezier(.24,.62,.21,1)'});
    }
    if(!jump){describe();renderTable?.(uci);schedule();}
  }
  function start(count){
    step=0;
    fill(film,"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR","",false);
    for(let i=0;i<count;i++)tick(true);
    describe();renderTable?.();schedule();
  }
  motion.onclick=()=>{
    paused=!paused;
    if(!paused&&step===moves90.length)return start(1);
    describe();schedule();
  };
  // Pause animation behind dialogs. Resume only when the last one closes,
  // respecting the player's pause setting and the replay's viewport state.
  const overlays=new MutationObserver(schedule);
  overlays.observe(document.body,{subtree:true,attributes:true,attributeFilter:["open"]});
  window.addEventListener("pagehide",()=>clearTimeout(timer));
  document.addEventListener("visibilitychange",schedule);
  if(window.IntersectionObserver)new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;schedule();}).observe(film);
  // Reduced motion shows successive still diagrams, with no sliding or rotation.
  window.addEventListener("pageshow",schedule);
  // The replay is in a closed disclosure. Build it on first opening.
  const replayDetails=film.closest('details');
  let replayReady=false;
  function prepareReplay(){
    if(replayReady)return;
    replayReady=true;
    start(1);
  }
  if(!replayDetails||replayDetails.open)prepareReplay();
  else replayDetails.addEventListener('toggle',()=>{if(replayDetails.open)prepareReplay()});

  // Curated practice suggestions, not popularity or win-rate claims. Checked against openings.js.
  const suggestions90=[[0,"Italian Game","1. e4 e5 2. Nf3 Nc6 3. Bc4","r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R","f1c4"],
    [9,"Scandinavian Defense","1. e4 d5 2. exd5 Qxd5 3. Nc3 Qa5","rnb1kbnr/ppp1pppp/8/q7/8/2N5/PPPP1PPP/R1BQKBNR","d5a5"],
    [2,"Scotch Game","1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4","r1bqkbnr/pppp1ppp/2n5/8/3NP3/8/PPP2PPP/RNBQKB1R","f3d4"],
    [8,"Caro-Kann Advance","1. e4 c6 2. d4 d5 3. e5 Bf5","rn1qkbnr/pp2pppp/2p5/3pPb2/3P4/8/PPP2PPP/RNBQKBNR","c8f5"],
    [1,"Ruy Lopez","1. e4 e5 2. Nf3 Nc6 3. Bb5","r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R","f1b5"],
    [17,"Nimzo-Indian Defense","1. d4 Nf6 2. c4 e6 3. Nc3 Bb4","rnbqk2r/pppp1ppp/4pn2/8/1bPP4/2N5/PP2PPPP/R1BQKBNR","f8b4"],
    [21,"Réti Opening","1. Nf3 d5 2. c4","rnbqkbnr/ppp1pppp/8/3p4/2P5/5N2/PP1PPPPP/RNBQKB1R","c2c4"],
    [6,"Sicilian Najdorf","1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6","rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R","a7a6"]];
  const casual=el("casual227");
  let starting=false;
  async function startGuest(trigger,line){
    if(starting || root.querySelector("dialog[open]"))return;
    starting=true;
    const notice=el("guestNotice227");
    notice.hidden=true;
    trigger.setAttribute("aria-busy","true");
    try{
      await prepareStyles();
      const {practice}=await import("./guest227.js?v=238");
      if(root.isConnected&&!document.querySelector("dialog[open]"))practice({root,fill,openPreview,trigger,line});
    }catch{
      notice.textContent="Couldn’t open the board. Check your connection and try again.";
      notice.hidden=false;
    }finally{
      trigger.removeAttribute("aria-busy");
      starting=false;
    }
  }
  casual.onclick=()=>startGuest(casual);
  const picks=root.querySelectorAll(".pickRating90 button");
  function showPair(n){
    const pair=el("choices90");
    picks.forEach((btn,i)=>btn.setAttribute("aria-pressed",String(i===n)));
    pair.replaceChildren();
    suggestions90.slice(n*2,n*2+2).forEach(([id,name,pgn,fen,move],i)=>{
      const btn=node("button"),board=node("div","","diagram86"),info=node("div"),color=node("small");
      board.setAttribute("aria-hidden","true");
      fill(board,fen,move,!!i,false);
      color.dataset.t=i?"black":"white";
      const action=node("span","","train90");
      action.dataset.t="train";
      const moves=node("p",pgn);moves.dir="ltr";
      const title=node("h3",name);title.dataset.t="op"+id;
      info.append(color,title,moves,action);
      btn.append(board,info);
      btn.setAttribute("aria-haspopup","dialog");
      btn.onclick=()=>startGuest(btn,{name,pgn,black:!!i});
      pair.append(btn);
    });
    refresh(pair);
  }
  picks.forEach((btn,i)=>btn.onclick=()=>showPair(i));
  const openingList=el("choices90");
  if(window.IntersectionObserver){
    const prepare=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){
        prepare.disconnect();
        if(!openingList.childElementCount)showPair(0);
      }
    },{rootMargin:'500px'});
    prepare.observe(el("openings90"));
    el("openings90").addEventListener("focusin",()=>{
      if(!openingList.childElementCount)showPair(0);
    });
  }else showPair(0);
  const medals=root.querySelectorAll("[data-honor]");
  medals.forEach(btn=>btn.onclick=()=>{
    medals.forEach(x=>x.setAttribute("aria-pressed",String(x===btn)));
    el("award90").firstElementChild.dataset.t=btn.dataset.honor;
    refresh(el("award90"));
  });
  const diagrams=[
    "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR",
    "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR",
    "r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR",
    "r1b1kbnr/ppppqppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR",
    "r1b1kbnr/ppppqppp/8/n3p2Q/2B1P3/2P5/PP1P1PPP/RNB1K1NR"
  ];
  // On touch screens a synthesized mouse click can be delayed or lost as
  // focus moves between the page and a dialog. Activate on a completed tap.
  for(const trigger of root.querySelectorAll("#tryMate,[data-shot86]")){
    let start;
    trigger.addEventListener("touchstart",event=>{
      start=event.touches.length===1?event.touches[0]:null;
    },{passive:true});
    trigger.addEventListener("touchcancel",()=>{start=null},{passive:true});
    trigger.addEventListener("touchmove",event=>{
      const point=event.touches[0];
      if(start && (!point || event.touches.length!==1 ||
        Math.hypot(point.clientX-start.clientX,point.clientY-start.clientY)>10))start=null;
    },{passive:true});
    trigger.addEventListener("touchend",event=>{
      const point=event.changedTouches[0],first=start;
      start=null;
      if(!first||!point||first.identifier!==point.identifier||event.touches.length||
         !event.cancelable||event.defaultPrevented||
         Math.hypot(point.clientX-first.clientX,point.clientY-first.clientY)>10)return;
      event.preventDefault();
      trigger.focus({preventScroll:true});
      trigger.click();
    },{passive:false});
  }
  // Native dialogs handle Escape and focus containment. Only dismiss a gesture
  // that starts and ends outside, so dragging a zoomed image never closes it.
  function openPreview(panel, trigger, cleanup){
    function outside(event){
      if(event.target!==panel)return false;
      const rect=panel.getBoundingClientRect();
      return event.clientX<rect.left || event.clientX>rect.right ||
             event.clientY<rect.top || event.clientY>rect.bottom;
    }
    let backdrop=false;
    panel.onpointerdown=event=>{backdrop=event.isPrimary && event.button===0 && outside(event);};
    panel.onpointercancel=()=>{backdrop=false;};
    panel.onclick=event=>{
      if(backdrop && outside(event))panel.close();
      backdrop=false;
    };
    panel.onclose=()=>{
      if(panel.open)return;
      cleanup();
      if(trigger.isConnected && document.activeElement===document.body){
        trigger.focus({preventScroll:true});
      }
    };
    panel.showModal();
  }

  // Reuse the review positions from White's side without loading the member app.
  {
    const dialog=el("inline240");
    const track=step=>import("./growth240.js").then(m=>m.log(step)).catch(()=>{});
    if(!protectedLink&&!location.hash)import("./growth240.js").then(m=>m.start()).catch(()=>{});
    el("tryMate").addEventListener("click",()=>track("cta"));
    el("tryMate").onclick=()=>{
      if(document.querySelector("dialog[open]"))return;
      const panel=node("dialog"),spot=node("div");
      // Preserve the trigger’s scroll position when moving the board into the top layer.
      spot.style.height=dialog.offsetHeight+"px";
      spot.setAttribute("aria-hidden","true");
      window.ground233?.(board,null);
      panel.id="mateDemo";
      panel.setAttribute("aria-labelledby","mateTitle");
      const close=node("button","×");
      close.id="closeMate";close.setAttribute("aria-label","Close");
      close.onclick=()=>panel.close();
      dialog.querySelector(".mateRow").append(close);
      dialog.before(spot);
      root.append(panel);
      panel.append(dialog);
      openPreview(panel,el("tryMate"),()=>{
        window.ground233?.(board,null);
        close.remove();spot.replaceWith(dialog);panel.remove();
        draw(solved);
      });
      // WebKit needs fresh Chessground bounds after crossing a dialog boundary.
      draw(solved);
      // Keep keyboard focus on the close control until the player tabs into the board.
      // A focused square intentionally swaps Chessground for the keyboard layer.
      close.focus({preventScroll:true});
    };

    el("start240").addEventListener("click",()=>dialog.closest("dialog")?.close());
    const board=dialog.querySelector("#mateBoard");
    const status=dialog.querySelector("#mateStatus");
    const reset=dialog.querySelector("#resetMate");
    const names=["king","queen","rook","bishop","knight","pawn"];
    // Fixed diagram. Verify against chess.js in tests/landing86.mjs so the
    // public puzzle needs no member code or engine download.
    const mateTargets={"h5":"g6 f7 h6 h7 h4 h3 g4 f3 e2 d1 g5 f5 e5","c4":"b5 a6 d5 e6 f7 d3 e2 f1 b3","a2":"a3 a4","b2":"b3 b4","c2":"c3","d2":"d3 d4","f2":"f3 f4","g2":"g3 g4","h2":"h3 h4","b1":"a3 c3","e1":"e2 f1 d1","g1":"e2 f3 h3"};
    const prompt="Choose a white piece, then its destination.";
    let selected,solved,untouched=false;
    // Reuse the starting tiles only until a gesture or keyboard move can
    // change the selection, drawing layer, or position.
    const touched=()=>{untouched=false};
    for(const type of ["pointerdown","mousedown","touchstart","keydown"])
      board.addEventListener(type,touched,{capture:true,passive:true});
    function showTargets(origin){
      const moves=mateTargets[origin]?.split(" ")||[];
      for(const cell of board.children){
        const button=cell.querySelector("button");
        const legal=moves.includes(cell.dataset.at);
        button.classList.toggle("legal",legal);
        if(legal)button.setAttribute("aria-description","Legal move target");
        else button.removeAttribute("aria-description");
      }
    }

    function play(button){
      touched();
      if(solved)return;
      track("puzzle");
      const square=button.parentElement.dataset.at;
      if(selected)selected.setAttribute("aria-pressed","false");
      if(button.dataset.white){
        selected=button===selected?null:button;
        if(selected)selected.setAttribute("aria-pressed","true");
        showTargets(selected?square:null);
        status.textContent=selected?square+" selected. Choose a destination.":"Choose a white piece.";
        return;
      }
      if(!selected){
        status.textContent="Choose a white piece first.";
        return;
      }
      if(selected.parentElement.dataset.at==="h5" && square==="f7"){
        window.academySound?.play("win");
        draw(true);
        track("solved");
        window.firstMate291?.(status.parentElement,"h5f7");
        reset.focus({preventScroll:true});
      }else{
        selected=null;
        showTargets(null);
        status.textContent="Try again. Which square near the king do your queen and bishop both attack?";
      }
    }

    function draw(won){
      if(!won)dialog.querySelector(".mateInvite291")?.remove();
      solved=won;
      untouched=!won;
      selected=null;
      status.textContent=won?"4. Qxf7# · "+t("mate")+"! The bishop on c4 protects your queen on f7. The king has no escape.":prompt;
      el("start240").hidden=!won;
      el("hint240").disabled=won;
      const diagram=diagrams[won?2:1];
      const expand233=Object.create(null);
      // Build each accessible square in the fragment before committing the board.
      fill(board,diagram,won?"h5f7":"g8f6",false,true,(cell,symbol,square)=>{
        expand233[square]=symbol;
        const index=kind.indexOf(symbol);
        const piece=index>=0;
        const white=index>=0 && index<6;
        const button=node("button");
        const description=piece?(white?"White ":"Black ")+names[index%6]:"empty";
        button.setAttribute("aria-label",cell.dataset.at+" "+description);
        if(white){
          button.dataset.white="true";
          button.setAttribute("aria-pressed","false");
        }
        button.disabled=won;
        button.tabIndex=cell.dataset.at==="e4"?0:-1;
        button.onclick=()=>play(button);
        cell.append(button);
      });
      board.removeAttribute("aria-busy");
      // This locked demonstration has just two verified positions.
      // The same complete legal destinations drive drag and keyboard input.
      const side=won?'b':'w';
      const position={
        fen:()=>diagram+' '+side+' KQkq - '+(won?'0':'4')+' 4',
        turn:()=>side,
        isCheck:()=>won,
        moves:()=>won?[]:Object.entries(mateTargets).flatMap(([from,list])=>
          list.split(' ').map(to=>({from,to}))),
        get:square=>{
          const piece=expand233[square];
          if(!piece||piece==='.')return;
          return {type:piece.toLowerCase(),color:piece===piece.toUpperCase()?'w':'b'};
        }
      };
      // Wait for the DOM writes above to settle before reading board bounds.
      const tile=board.firstElementChild;
      requestAnimationFrame(()=>{
        if(solved!==won||!board.isConnected||board.firstElementChild!==tile)return;
        window.ground233?.(board,position,false,won?{from:"h5",to:"f7"}:{from:"g8",to:"f6"},{locked:won});
      });
    }
    // One tab stop for the board. Arrow keys move between squares.
    board.onkeydown=event=>{
      const delta={ArrowUp:-8,ArrowDown:8,ArrowLeft:-1,ArrowRight:1}[event.key];
      if(!delta)return;
      event.preventDefault();
      const cells=Array.from(board.children);
      const i=cells.indexOf(event.target.parentElement);
      if((delta===1 && i%8===7)||(delta===-1 && i%8===0))return;
      cells[i+delta]?.querySelector("button").focus();
    };
    board.onfocusin=event=>{
      const previous=board.querySelector('[tabindex="0"]');
      if(previous===event.target)return;
      if(previous)previous.tabIndex=-1;
      event.target.tabIndex=0;
    };
    reset.onclick=()=>{
      // Focus can force synchronous layout. On an unchanged board restore
      // focus before invalidating the status line's text and layout.
      const start=untouched && board.querySelector('[data-at="e4"] button[tabindex="0"]');
      if(start){
        if(document.activeElement!==start)start.focus({preventScroll:true});
        if(status.textContent!==prompt)status.textContent=prompt;
        return;
      }
      draw(false);
      board.querySelector('[tabindex="0"]').focus({preventScroll:true});
    };
    el("hint240").onclick=()=>{
      track("hint");
      status.textContent="Your bishop on c4 points to f7. Which piece can join the attack with check?";
    };
    draw(false);
  };

  // Black is at the bottom, as in the corresponding member review.
  function diagram(id,n,move,caption,lines,mark=""){
    const board=el(id);
    board.setAttribute("aria-label",caption);
    fill(board,diagrams[n],move,true);
    if(mark)board.querySelector('[data-at="'+move.slice(2)+'"]').dataset.note=mark;
    const ns="http://www.w3.org/2000/svg";
    const overlay=document.createElementNS(ns,"svg");
    overlay.setAttribute("viewBox","0 0 800 800");
    overlay.setAttribute("aria-hidden","true");
    for(const [from,to,color] of lines){
      const x=file.indexOf(from[0])*100+50, y=from[1]*100-50;
      const dx=(file.indexOf(to[0])-file.indexOf(from[0]))*100, dy=(to[1]-from[1])*100;
      const arrow=document.createElementNS(ns,"path");
      const len=Math.hypot(dx,dy)-12;
      arrow.setAttribute("transform","translate("+x+" "+y+") rotate("+Math.atan2(dy,dx)*180/Math.PI+")");
      arrow.setAttribute("d","M23 -7 H"+(len-37)+" V-21 L"+len+" 0 l-37 21 V7 H23 Z");
      arrow.setAttribute("fill",color);
      overlay.append(arrow);
    }
    board.append(overlay);
  }
  const danger="#e54548",defense="#27986e";
  const threat=[["h5","f7",danger],["c4","f7",danger]];
  const review=[
    ["f1c4","3. Bc4","look",threat],
    ["g8f6","blunder","why",threat.slice(0,1),"??"],
    ["h5f7","mate","end",[["c4","f7",danger]],"#"]
  ];
  let current=1,lessonStep=0;
  function select(n){
    if(!review[n])return;
    current=n;
    const [move,name,reason,lines,mark]=review[n];
    const title=n?t(name):name;
    diagram("review86",n,move,title+". "+t(reason),lines,mark);
    el("analysis86").replaceChildren(node("strong",title),node("p",t(reason)));
    el("analysis86").dataset.frame=n;
    root.querySelectorAll("[data-ply86]").forEach((btn,i)=>btn.setAttribute("aria-pressed",String(i===n)));
    el("prev86").disabled=n===0;
    el("next86").disabled=n===review.length-1;
  }
  el("prev86").onclick=()=>select(current-1);
  el("next86").onclick=()=>select(current+1);
  root.querySelectorAll("[data-ply86]").forEach((btn,i)=>btn.onclick=()=>select(i));
  root.querySelector(".scrub86").onkeydown=event=>{
    const delta={ArrowLeft:-1,ArrowRight:1}[event.key];
    if(!delta)return;
    event.preventDefault();
    select(current+delta);
    root.querySelector('[data-ply86="'+current+'"]').focus({preventScroll:true});
  };
  const lesson=[
    [0,"f1c4",threat,"attack","reason","defend"],
    [3,"d8e7",[["e7","f7",defense]],"safe","whySafe","continue"],
    [4,"c6a5",[["a5","c4",defense]],"counter","whyCounter","restart"]
  ];
  function teach(n){
    lessonStep=n;
    if(n===lesson.length-1)window.inviteGuest230?.(el("advance86"));
    const [position,move,lines,title,detail,action]=lesson[n];
    diagram("retry86",position,move,t(title)+" "+t(detail),lines);
    el("tip86").replaceChildren(node("strong",t(title)),node("p",t(detail)));
    el("advance86").textContent=t(action);
    el("advance86").onclick=()=>teach((n+1)%lesson.length);
    root.querySelectorAll("[data-step86]").forEach((btn,i)=>btn.setAttribute("aria-pressed",String(n===i)));
  }
  root.querySelectorAll("[data-step86]").forEach((btn,i)=>btn.onclick=()=>teach(i));
  function mode(retry){
    el("watch90").setAttribute("aria-pressed",String(!retry));
    el("retry90").setAttribute("aria-pressed",String(retry));
    el("guide90").hidden=el("saveBoard90").hidden=!retry;
    el("analysis86").hidden=el("analysisBoard90").hidden=retry;
  }
  el("watch90").onclick=()=>mode(false);
  el("retry90").onclick=()=>mode(true);
  root.querySelectorAll("[data-shot86]").forEach(btn=>btn.onclick=()=>{
    if(document.querySelector("dialog[open]"))return;
    const image=btn.querySelector("img");
    const dialog=document.createElement("dialog");
    dialog.id="shot86";
    dialog.setAttribute("aria-labelledby","shotName86");
    dialog.innerHTML=`
      <div><strong id="shotName86"></strong>
        <button id="zoom86" aria-controls="pan86" data-t="zoom"></button>
        <button id="close86" data-label="close" aria-label="Close">✕</button>
      </div>
      <div id="pan86" tabindex="0"></div>`;
    dialog.querySelector("#shotName86").textContent=btn.querySelector("[data-t]").textContent;
    const zoom=dialog.querySelector("#zoom86"),pan=dialog.querySelector("#pan86");
    const preview=new Image();
    preview.alt=image.alt;
    preview.src=image.src;
    pan.append(preview);
    zoom.onclick=()=>{
      zoom.dataset.t=pan.classList.toggle("enlarge86")?"fit":"zoom";
      zoom.textContent=t(zoom.dataset.t);
      pan.scrollTo(0,0);
    };
    dialog.querySelector("#close86").onclick=()=>dialog.close();
    refresh(dialog);
    el("gallery86").append(dialog);
    openPreview(dialog,btn,()=>dialog.remove());
  });
  root.querySelectorAll("[data-crest]").forEach(crest=>crest.append(window.academyPiece(+crest.dataset.crest)));
  const reviewDetails=el('review268');
  const paint=()=>{
    describe();
    if(reviewDetails.open){select(current);teach(lessonStep)}
  };
  reviewDetails.addEventListener('toggle',()=>{if(reviewDetails.open)paint()});
  window.addEventListener("locale90",paint);
  paint();
  if(guestRoute==="arena")startGuest(casual);
  if(guestRoute==="library"||guestRoute==="catalog")el("openings90").scrollIntoView();
  const routeLine=/^opening-(\d+)-([wb])$/.exec(guestRoute);
  const entry=routeLine && suggestions90.find(row=>row[0]===Number(routeLine[1]));
  if(entry)startGuest(casual,{name:entry[1],pgn:entry[2],black:routeLine[2]==="b"});
})();
