(() => {
  const E = (id) => (globalThis.academyViews ?? document).getElementById(id);
  const effectiveDepth = () => String(gmStockfish.depth(E("depth").value));
  if (gmStockfish.mobile) {
    for (const opt of [...E("depth").options]) {
      if (Number(opt.value)>15) opt.remove();
    }
    E("depth").add(new Option("Deep · 15","15"));
    if (!E("depth").value) E("depth").value="12";
  }
  // The isolated reviewer page owns no member preferences, history or account.
  const temporary = E("gameReview").hasAttribute("data-temporary-review");
  const status = (s) => (E("reviewStatus").textContent = s);
  const symbols = { Miss:"×", Good:"•", Forced:"", Brilliant: "!!", "Great move":"!", "Best move":"★", Excellent:"✓", "Opening theory":"📖", Blunder: "??", Mistake: "?", Inaccuracy: "?!" };
  const filters = [...E("reviewSummary").querySelectorAll("button")];
  const list = E("reviewRows"),
    input = E("reviewPGN"),
    stage = E("stage70");
  if (!temporary) import("./src/growth/entry.js").then(({install}) =>
    install(input, () => !!window.findComeback85, () => {
      const side = E("trainingSide").value;
      return ["w","b"].includes(side) ? side : undefined;
    })).catch(() => {});
  let publicShare;
  let comparison, mountComparison266, filterSide="";
  let worker,
    run = 0,
    rows = [],
    ChessRules,
    chosen = -1,
    branch = -1,
    mode = "played",
    filter = "All",
    flipped = false,
    touched = false,
    headers = {},
    analyzed = null,
    analyzedDepth = null, analyzedPV = null, analyzedEngine = "",
    complete = false,
    cancelWait;
  const variant=E("reviewEngine132");
  let requestedFull=false;
  function chooseEngine(full){
    requestedFull=full;
    variant.value=full?"full":"lite";
    E("engineHelp132").textContent=full
      ? "Full uses a larger neural network. Analyzing may download about 99 MB and use more memory."
      : "Lite runs on this device. Select Full for the larger neural network.";
  }
  chooseEngine(false);
  variant.onchange=()=>chooseEngine(variant.value==="full");
  window.addEventListener("pageshow",event=>{if(event.persisted)chooseEngine(false);});
  function add(root, tag, text, cls) {
    const node = document.createElement(tag);
    node.textContent = text;
    if (cls) node.className = cls;
    root.append(node);
    return node;
  }
  // Speak only chess facts from the selected position. No PGN headers or comments.
  function spokenMove(m, past=false) {
    const names = {p:"pawn",n:"knight",b:"bishop",r:"rook",q:"queen",k:"king"};
    const square = s => s[0].toUpperCase()+" "+s[1];
    if (m.san.startsWith("O-O")) return (past?"castled":"castle")+(m.san.startsWith("O-O-O")?" queenside":" kingside");
    let action = (past?"moved":"move")+" the "+names[m.piece]+" from "+square(m.from)+" to "+square(m.to);
    if (m.captured) action += ", taking the "+names[m.captured]+(m.flags.includes("e")?" en passant":"");
    if (m.promotion) action += ", promoting to a "+names[m.promotion];
    return action;
  }

  function commentary(r, view, at, side, Chess) {
    const game = new Chess(r.fen);
    const who = color => color === side ? "you" : "your opponent";
    const lead = "Move "+r.turn+". ";
    if (view === "before") return lead+(r.side===side?"Your turn.":"Your opponent to move.")+
      " Look for checks, captures, and threats before you choose.";
    let m;
    if (at >= 0) {
      for (const san of r.line.slice(0,at+1)) m = game.move(san);
    } else {
      m = game.move(view==="best" ? r.bestU : r.played);
      if (view==="reply") m = game.move(r.refutation);
    }
    const effect = move => move.san.endsWith("#")?" Checkmate.":move.san.endsWith("+")?" Check.":"";
    if (view !== "played") return (view==="reply"?"One possible reply. ":"Stockfish suggests this for " + who(m.color)+". ")+
      spokenMove(m)+"."+effect(m);
    let line = (m.color===side?"You ":"Your opponent ")+spokenMove(m,true)+"."+effect(m);
    if (game.isCheckmate()) return line;
    if (game.isStalemate()) return line+" Stalemate. The game is drawn.";
    if (!r.label) return line+" This move hasn't been evaluated yet.";
    line += " "+r.label+".";
    if (r.needsReview && r.refutation) {
      const reply = game.move(r.refutation);
      line += " That lets "+who(reply.color)+" "+spokenMove(reply)+"."+effect(reply);
    }
    if (r.needsReview && r.bestU && r.bestU!==r.played) {
      const other = new Chess(r.fen), best = other.move(r.bestU);
      line += " Stockfish prefers this instead. "+spokenMove(best)+"."+effect(best);
      if (!other.isGameOver() && !best.captured && !best.san.endsWith("+") && r.line?.length>=3 && r.line[0]===best.san) {
        const response = other.move(r.line[1]), follow = other.move(r.line[2]);
        line += " If "+who(response.color)+" "+(response.color===side?"choose":"chooses")+" to "+spokenMove(response)+
          ", "+who(follow.color)+" can "+spokenMove(follow)+"."+effect(follow);
      }
    } else if (!game.isGameOver() && !m.captured && !m.san.includes("+")) {
      if (m.san.startsWith("O-O")) line+=" Castling also brings the rook toward the center.";
      else if (game.isAttacked(m.to,game.turn()) && !game.isAttacked(m.to,m.color))
        line+=" That piece is attacked and has no direct defender. Check whether taking it is safe.";
      else if (m.piece==="p" && ["d4","d5","e4","e5"].includes(m.to))
        line+=" The pawn takes space in the center.";
      else if (r.turn<=10 && ["n","b"].includes(m.piece) && m.from[1]===(m.color==="w"?"1":"8") && m.to[1]!==m.from[1])
        line+=" That brings a piece off the back rank and into play.";
      else if (r.played===r.bestU) line+=" That matches Stockfish’s first choice.";
    }
    return line;
  }

  function mountVoice() {
    if (temporary) return;
    let synth;
    try { if (window.SpeechSynthesisUtterance) synth = window.speechSynthesis; } catch {}
    const steps = E("reviewNext").parentElement;
    const play = add(steps,"button","");
    E("reviewNext").before(play);
    const audio = synth ? add(steps,"button","") : null;
    steps.style.gridTemplateColumns = "repeat("+(audio?6:5)+", minmax(0,1fr))";
    const notice = document.createElement("span");
    notice.setAttribute("role","status");
    E("analysis70").after(notice);
    function icon(button,label,d) {
      button.type="button";
      button.title=label;
      button.setAttribute("aria-label",label);
      const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
      svg.setAttribute("viewBox","0 0 24 24");
      svg.setAttribute("aria-hidden","true");
      const path=document.createElementNS(svg.namespaceURI,"path");
      path.setAttribute("d",d);
      svg.append(path);
      button.replaceChildren(svg);
    }
    let playing=false, voice=false, timer, current, generation=0;
    function paint() {
      icon(play,playing?"Pause":"Play",playing?"M8 5v14M16 5v14":"M6 4l13 8-13 8Z");
      play.style.color="#edc469";
      if (audio) icon(audio,voice?"Mute coach":"Enable spoken coaching",
        "M3 9h4l5-4v14l-5-4H3Z "+(voice?"M16 8q4 4 0 8M19 5q7 7 0 14":"M16 10l5 5m0-5-5 5"));
    }
    function cancel() {
      generation++;
      clearTimeout(timer);
      const active=current;
      current=null;
      if (active) { try { synth.cancel(); } catch {} }
      if (playing) { playing=false; paint(); }
    }
    function available() {
      return !document.hidden && !window.inMatch && !E("gameReview").classList.contains("hidden");
    }
    function nextMatch(index) {
      let next=index+1;
      while (rows[next] && !matches(rows[next])) next++;
      return next;
    }
    function runMove() {
      if (!available() || !rows[chosen]) return cancel();
      playing=true;
      paint();
      const token=++generation, index=chosen, source=rows;
      function advance() {
        if (token!==generation) return;
        const next=nextMatch(index);
        if (!available() || rows!==source || chosen!==index || !rows[next]) return cancel();
        select(next,false);
        runMove();
      }
      if (!voice) {
        if (!rows[nextMatch(index)]) return cancel();
        timer=setTimeout(advance,1000);
        return;
      }
      function fallback() {
        if (token!==generation) return;
        cancel();
        voice=false;
        paint();
        notice.textContent="Voice unavailable. Continuing without sound.";
        runMove();
      }
      try {
        const speech=new window.SpeechSynthesisUtterance(
          commentary(rows[index],mode,branch,E("trainingSide").value,ChessRules));
        current=speech;
        speech.lang="en-US";
        speech.rate=1.1;
        speech.onerror=()=>{ if(current===speech) fallback(); };
        speech.onend=()=>{
          if (token!==generation || current!==speech) return;
          clearTimeout(timer);
          current=null;
          timer=setTimeout(advance,100);
        };
        timer=setTimeout(fallback,45000);
        synth.speak(speech);
      } catch { fallback(); }
    }
    play.onclick=()=>{
      if (playing) return cancel();
      if (!available() || !rows[chosen]) return;
      const first=rows.findIndex(matches);
      if (first<0) return;
      notice.textContent="";
      touched=true;
      if (mode!=="played") select(chosen,false);
      else if (!rows[nextMatch(chosen)]) select(first,false);
      runMove();
    };
    if (audio) audio.onclick=()=>{
      const resume=playing;
      cancel();
      voice=!voice;
      notice.textContent="";
      paint();
      if (resume) runMove();
    };
    paint();
    window.addEventListener("visit",({detail})=>{ if(detail!=="gameReview") cancel(); });
    window.addEventListener("pagehide",()=>cancel());
    window.addEventListener("liveStart",()=>cancel());
    document.addEventListener("visibilitychange",()=>{ if(document.hidden) cancel(); });
    E("trainingSide").addEventListener("change",()=>cancel());
    function refresh(gradeOnly=false) {
      if (!gradeOnly || !playing) cancel();
      play.disabled = !rows[chosen];
    }
    refresh();
    return refresh;
  }
  let refreshVoice;
  try { refreshVoice = mountVoice(); } catch { /* Text review remains available. */ }

  function setup(open) {
    E("reviewSetup").hidden = !open;
    E("edit70").setAttribute("aria-expanded", String(open));
    E("edit70").textContent = open ? "Close" : "Engine, depth & PGN";
  }
  function stop() {
    run++;
    cancelWait?.();
    cancelWait = null;
    worker?.terminate();
    worker = null;
    variant.disabled = E("reviewLines123").disabled = E("depth").disabled = input.disabled = E("reviewStart").disabled = false;
    E("reviewStop").hidden = E("reviewStop").disabled = true;
    E("edit70").hidden = !rows.length;
    setup(!rows.length);
  }
  let savedPanel;
  function clearSaved(){
    savedPanel?.querySelector("dialog")?.close();
    savedPanel?.remove();
    savedPanel=null;
  }
  if(!temporary){
    window.addEventListener("liveStart",clearSaved);
    window.addEventListener("visit",({detail})=>{
      clearSaved();
      if(!["coach","paths"].includes(detail)||window.inMatch)return;
      const anchor=E(detail==="coach"?"plan84":"climb204");
      if(!anchor)return;
      const panel=savedPanel=document.createElement("article");
      panel.className="panel";
      panel.hidden=true;
      anchor.after(panel);
      import("./trainer.js").then(({mountTrainer})=>{
        if(panel===savedPanel&&!window.inMatch)mountTrainer(panel,{
          rows:[],savedOnly:true,academy:window.academyHome84?.rating
        });
      }).catch(()=>panel.remove());
    });
  }
  let report,practice,lens,comments={};
  function removePractice(){
    practice?.querySelector("dialog")?.close();
    practice?.remove();
    practice=null;
  }
  window.addEventListener("liveStart",removePractice);
  window.addEventListener("visit",e=>{
    if(e.detail!=="gameReview")practice?.querySelector("dialog")?.close();
    else if(complete&&!practice&&!window.inMatch)refreshReport();
  });
  async function refreshReport(){
    const source=rows;
    if(!complete||window.inMatch)return;
    try{
      const {mount}=await import("./report239.js");
      if(!complete||rows!==source||window.inMatch)return;
      if(!report){
        report=document.createElement("article");
        report.id="report239";
        report.className="panel";
        E("trainSummary").before(report);
        report.addEventListener("keydown",event=>{
          if(event.target.tagName==="SELECT")event.stopPropagation();
        });
      }
      const side=E("trainingSide").value;
      mount(report,{rows,side,academy:temporary?null:window.academyHome84?.rating,
        elo:headers[side==="w"?"WhiteElo":"BlackElo"],depth:analyzedDepth,engine:analyzedEngine,
        openDaily:temporary?null:()=>{
          if(window.inMatch||source!==rows||!complete)return;
          page("coach");
          requestAnimationFrame(()=>E("plan84")?.scrollIntoView({block:"start"}));
        },
        jump(i){
          if(window.inMatch||source!==rows)return;
          if(filter!=="All")filters[0].click();
          select(i,true,true);
          lens?.open("overview");
          changeMode("before");
        }});
      lens?.clear();
      lens=null;
      const active=()=>complete&&!window.inMatch&&source===rows&&side===E("trainingSide").value;
      import("./review-story.mjs").then(({mountReview})=>{
        if(!active()||lens)return;
        let history=[];
        if(!temporary&&window.academyLocalProfile){
          try{history=JSON.parse(localStorage.getItem("gm84:"+window.academyLocalProfile+":coach254"))?.games||[]}catch{}
        }
        lens=mountReview({E,rows,side,headers,comments,depth:analyzedDepth,history,active,temporary,walk,filterBy:s=>applyFilter(s?'Player':'All',s),
          rating:temporary?null:window.academyHome84?.rating,
          select(i,scroll=true){
            if(filter!=="All"||filterSide)applyFilter("All","",false);
            lens?.open("overview");
            select(i,true,scroll);
            const move=report.querySelector("select");
            if(rows[i].side===side&&move){
              move.value=String(i);
              move.dispatchEvent(new Event("change"));
            }
          }});
        lens.update(chosen,filterSide,filter);
        lens.describe(chosen,mode,branch);
      }).catch(error=>console.warn("Game story unavailable",error));
      removePractice();
      const owner=report;
      import("./trainer.js").then(({mountTrainer})=>{
        if(owner!==report||source!==rows||!complete||window.inMatch||side!==E("trainingSide").value)return;
        removePractice();
        practice=document.createElement("section");
        practice.id="decisionLab";
        practice.className="panel";
        owner.before(practice);
        const selectors=owner.querySelectorAll("select");
        if(selectors[1])selectors[1].addEventListener("change",()=>{
          if(practice)practice.dataset.band=selectors[1].value;
        });
        mountTrainer(practice,{rows,side,temporary,depth:analyzedDepth,
          academy:temporary?null:window.academyHome84?.rating,
          elo:headers[side==="w"?"WhiteElo":"BlackElo"],
          show(i){
            selectors[0].value=String(i);
            selectors[0].dispatchEvent(new Event("change"));
            lens?.open("insights");
            owner.scrollIntoView({block:"start"});
          }});
      }).catch(()=>{if(owner===report&&practice)practice.textContent="Decision practice unavailable. The full report is below.";});
    }catch{
      if(source!==rows||!complete)return;
      if(report)report.textContent="Detailed analysis unavailable. Move review is still available.";
      else status("Review complete. Detailed analysis could not load.");
    }
  }
  function reset() {
    removePractice();
    lens?.clear();lens=null;comments={};
    report?.remove();
    report=null;
    publicShare?.remove();
    complete = false;
    analyzed = null;
    rows = [];
    chosen = -1;
    refreshVoice?.();
    branch = -1;
    touched = false;
    comparison?.remove();
    comparison=null;
    filterSide="";
    filter = "All";
    E("reviewSummary").hidden = false;
    E("filters71").setAttribute("aria-expanded", "true");
    mode = "played";
    flipped = E("trainingSide").value === "b";
    E("reviewWorkspace").hidden = E("trainSummary").hidden = true;
    E("performance84").hidden=E("alts84").hidden=true;
    E("performance84").open=false;
    E("turn85").hidden=true;
    E("line70").open = false;
    lastDiagram=undefined;
    E("reviewBoard").replaceChildren();
    list.replaceChildren();
    status("");
    stop();
  }
  function interrupt() {
    if (E("reviewStop").disabled) return;
    stop();
    if (chosen >= 0 && !rows[chosen].label) board(rows[chosen]);
    status(
      rows.length
        ? "Review stopped. You can still replay every move."
        : "Review stopped.",
    );
  }
  window.addEventListener("liveStart", interrupt);
  if (temporary) window.addEventListener("discardReview134", () => {
    input.value = "";
    headers = {};
    reset();
    chooseEngine(false);
  });
  window.addEventListener("visit",({detail})=>{if(detail!=="gameReview")window.findComeback85=false;});
  E("reviewStop").onclick = interrupt;
  E("edit70").onclick = () => {
    setup(E("reviewSetup").hidden);
    if (!E("reviewSetup").hidden) input.focus();
  };
  // Load only rules and scoring code when the player starts entering a PGN.
  // This does not read the PGN, load WASM or create a worker.
  function reviewModules(){
    return Promise.all([
      import("./assets/chess.mjs"),import("./review145.js?v=331"),
      import("./grades266.mjs"),import("./comparison266.mjs")
    ]);
  }
  input.addEventListener("focus",()=>{
    if(!window.inMatch)reviewModules().catch(()=>{});
  },{once:true});
  // Analyze only after an explicit review request, never during live play.
  window.academyReview = (pgn, side, id, onlineId=id, ply) => {
    if (window.inMatch) return;
    // History and post-game buttons never trigger a large network transfer.
    chooseEngine(false);
    const reuse = rows.length && analyzedEngine==="Lite" && analyzed === pgn && analyzedDepth === effectiveDepth() && analyzedPV===E("pv84").value &&
      (complete || !E("reviewStop").disabled);
    E("trainingSide").value = side;
    input.value = pgn;
    page("gameReview");
    if (reuse) {
      E("trainingSide").dispatchEvent(new Event("change"));
      if(complete){report204(onlineId);saveReview250(true)}
      if(Number.isInteger(ply))window.jump85(ply);
    } else startReview(id,false,onlineId,ply);
    E("gameReview").scrollIntoView({ block: "start" });
  };
  if (!temporary) E("reviewCurrent").onclick = () => {
    E("pgnout").click();
    input.value = E("pgnbox").value;
    E("trainingSide").value = E("aside").value;
    page("gameReview");
  };
  window.addEventListener("visit", ({ detail }) => {
    if (detail === "gameReview" && analyzed !== input.value) reset();
  });
  input.addEventListener("input", () => {
    if (input.value !== analyzed && rows.length) reset();
  });
  const scoreText = (score, mate) => {
    if (mate != null) return (mate > 0 ? "+" : "−") + "M" + Math.abs(mate);
    return (score > 0 ? "+" : "") + score.toFixed(2).replace("-", "−");
  };
  function player(id, color) {
    const root = E(id),
      side = color === "w" ? "White" : "Black";
    root.replaceChildren();
    const piece = add(root, "span", "", "side70");
    piece.dataset.side = color;
    piece.setAttribute("aria-hidden", "true");
    const name = headers[side];
    add(root, "strong", name && name !== "?" ? name : side);
    const rating = headers[side + "Elo"];
    if (/^\d{1,5}$/.test(rating)) add(root, "span", rating);
    if (["1-0", "0-1", "1/2-1/2"].includes(headers.Result))
      add(
        root,
        "b",
        headers.Result === "1/2-1/2"
          ? "½"
          : headers.Result[color === "w" ? 0 : 2],
      );
  }
  function drawArrow(m,reply=false) {
    const arrow = E("arrow70");
    arrow.style.display = m ? "block" : "none";
    if (!m) return;
    function center(s) {
      const x = s.charCodeAt(0) - 97,
        y = 8 - Number(s[1]);
      return [flipped ? 7 - x : x, flipped ? 7 - y : y].map(
        (n) => n * 100 + 50,
      );
    }
    const [x, y] = center(m.from),
      [a, b] = center(m.to);
    // Put the badge on the side away from the arrow, including after a flip.
    const marker = E("reviewBoard").querySelector(".mark70");
    if (marker && x > a) marker.classList.add("left70");
    const length = Math.hypot(a - x, b - y) - 33;
    const path = reply?arrow.firstElementChild.cloneNode(false):arrow.firstElementChild;
    if(reply){path.id="threat85";arrow.append(path);}
    path.setAttribute(
      "d",
      `M 9 -7 H ${length - 27} V -20 L ${length} 0 L ${length - 27} 20 V 7 H 9 Z`,
    );
    path.setAttribute(
      "transform",
      `translate(${x} ${y}) rotate(${(Math.atan2(b - y, a - x) * 180) / Math.PI})`,
    );
  }
  let lastDiagram;
  function board(r,gradeOnly=false) {
    refreshVoice?.(gradeOnly);
    const g = new ChessRules(r.fen),
      best = mode === "best",
      before = mode === "before";
    let m = null;
    if (branch >= 0) {
      for (const san of r.line.slice(0, branch + 1)) m = g.move(san);
    } else if (!before) m = g.move(best ? r.bestU : r.played);
    if(mode==="reply")m=g.move(r.refutation);
    const mark = mode==="reply"?"":best ? (branch > 0 ? "" : "✓") : symbols[r.label] || "";
    const surface = E("reviewBoard");
    // Retain the actual displayed position and the decision that produced it.
    if(!temporary && E("review140")) E("review140").dataset.position=JSON.stringify({
      fen:r.fen, played:r.san, current:g.fen(), side:r.side,
      title:r.number+" "+r.san, best:r.bestU || ""
    });
    stage.dataset.grade = best ? "Best" : r.label || "";
    // The first grade often updates the same board the player is viewing.
    // Keep piece nodes and coordinates in place when only the badge changes.
    const key=[g.fen(),flipped,m?.from,m?.to].join("|");
    if(lastDiagram===key && surface.children.length===64){
      surface.querySelector(".mark70")?.remove();
      if(m&&mark)add(surface.querySelector('[data-square="'+m.to+'"]'),"span",mark,"mark70");
    }else{
      const tiles=document.createDocumentFragment();
      player("top70", flipped ? "w" : "b");
      player("bottom70", flipped ? "b" : "w");
      for (let i = 0; i < 64; i++) {
        const j = flipped ? 63 - i : i,
          sq = "abcdefgh"[j % 8] + (8 - (j >> 3)),
          p = g.get(sq);
        const d = add(
          tiles,
          "div",
          p && !temporary ? glyph[p.color === "w" ? p.type.toUpperCase() : p.type] : "",
          "sq " +
            (((j >> 3) + (j % 8)) % 2 ? "dark" : "light") +
            (p?.color === "w" ? " white" : " black"),
        );
        d.dataset.square = sq;
        if (p) d.dataset.piece = p.color + p.type;
        if (p && temporary) d.append(window.academyPiece("kqrbnp".indexOf(p.type) + (p.color === "w" ? 0 : 6)));
        d.setAttribute(
          "aria-label",
          sq +
            " " +
            (p
              ? (p.color === "w" ? "White " : "Black ") +
                openingPieceNames[p.type]
              : "empty"),
        );
        if (p?.type==="k" && p.color===g.turn() && g.isCheck()) d.classList.add("check233");
        if (sq === m?.from || sq === m?.to) d.classList.add("move70");
        if (i >= 56) add(d, "span", sq[0], "coord file71");
        if (i % 8 === 7) add(d, "span", sq[1], "coord rank71");
        if (sq === m?.to && mark) add(d, "span", mark, "mark70");
      }
      surface.replaceChildren(tiles);
      lastDiagram=key;
    }
    E("threat85")?.remove();
    drawArrow(r.label || best || branch>=0 ? m : null);
    const lesson=E("consequence85");lesson.replaceChildren();
    lesson.hidden=!r.label;
    if(r.label){
      if(mode==="played" && branch<0 && r.needsReview && r.refutation){
        try{
          const test=new ChessRules(g.fen()),move=test.move(r.refutation);
          drawArrow(move,true);
          add(lesson,"span","Red arrow · "+move.san+(test.isCheckmate()?" delivers mate.":move.captured?" captures the "+openingPieceNames[move.captured]+" on "+move.to+".":move.san.includes("+")?" forces a reply to check.":" is Stockfish’s strongest reply at this depth."));
          const see=add(lesson,"button","See reply");
          see.onclick=()=>changeMode("reply");
        }catch{}
      }
      if(!temporary && !g.isGameOver()){
        const alternative=add(lesson,"button","Play from here");
        alternative.onclick=()=>window.arena85(g.fen(),g.turn());
      }
    }
    const alts=E("alts84");
    alts.hidden=!(r.candidates?.length>1);
    const area=alts.querySelector("div");area.replaceChildren();
    if(!alts.hidden){
      alts.querySelector("summary").textContent="Candidate lines · "+r.candidates.length;
      r.candidates.forEach((pv,i)=>add(area,"p",(i+1)+" · "+pv));
    }
    const pending = !r.label;
    const value = pending ? 0 : best || before ? r.before : r.after;
    // A root score is not a fresh evaluation of a deeper variation.
    const evaluation = pending || mode==="reply" ? "—" :
      branch > 0
        ? g.isCheckmate()
          ? g.turn() === "w"
            ? "0–1"
            : "1–0"
          : g.isDraw()
            ? "½–½"
            : "—"
        : before
          ? r.beforeText
          : best
            ? r.bestText
            : r.afterText;
    const meter = E("meter70");
    const white = 50 + 47 * Math.tanh(value / 4);
    meter.firstElementChild.style.height =
      (flipped ? 100 - white : white) + "%";
    meter.dataset.flip = String(flipped);
    meter.style.visibility = pending || branch > 0 || mode==="reply" ? "hidden" : "";
    E("eval71").title =
      "Evaluation bar · " +
      (branch > 0 ? "Return to the game for scores" : evaluation);
    meter.setAttribute("aria-label", "White evaluation " + evaluation+". Compare before and after.");
    meter.setAttribute("aria-pressed",String(before));
    meter.lastElementChild.textContent = evaluation;
    meter.lastElementChild.classList.toggle(
      "top70",
      flipped ? value >= 0 : value < 0,
    );
    meter.lastElementChild.classList.toggle("white70", value >= 0);
    E("score70").textContent = evaluation;
    E("reviewPosition").textContent =
      r.number +
      " " +
      (before
        ? "Before " + r.san
        : best
          ? r.best + " · Engine move"
          : pending ? r.san : r.san + (symbols[r.label] || "") + " · " + r.label);
    E("reason70").textContent = best
      ? "Instead of " +
        r.san +
        (symbols[r.label] || "") +
        " · " +
        (g.isCheckmate() ? "Checkmate" : "Stockfish’s choice")
      : before
        ? (r.side === "w" ? "White" : "Black") +
          " to move. Compare the two continuations."
        : pending
          ? E("reviewStop").disabled
            ? "No evaluation for this move. Open Depth & PGN to try again."
            : "Replay the moves now. Engine feedback appears here."
          : r.reason;
    if (branch >= 0) {
      E("reviewPosition").textContent =
        "Engine line · " + notation(r, branch, true) + r.line[branch];
      E("reason70").textContent =
        "Move " +
        (branch + 1) +
        " of " +
        r.line.length +
        " · Select Played to return to the game.";
    }
    if(mode==="reply"){
      E("reviewPosition").textContent=r.number+" "+r.san+" · "+m.san;
      E("reason70").textContent="Engine continuation after your move. Select Played to return.";
    }
    lens?.describe(chosen,mode,branch);
    E("analysis70").dataset.grade = best ? "Best" : r.label || "";
    E("line70").hidden = pending;
    E("played70").textContent = "Played " + r.san;
    E("reviewAlternative").textContent = pending ? "Best move" : "Best " + r.best;
    E("reviewAlternative").disabled = pending || r.played === r.bestU;
    for (const [id, k] of [
      ["before70", "before"],
      ["played70", "played"],
      ["reviewAlternative", "best"],
    ])
      E(id).setAttribute("aria-pressed", String(k === mode));
    if (
      E("variation70").dataset.grade !== (r.label || "") ||
      E("variation70").dataset.ply !== String(chosen) ||
      E("variation70").dataset.run !== String(run)
    ) {
      const detail = E("variation70");
      detail.dataset.grade = r.label || "";
      detail.dataset.ply = String(chosen);
      detail.dataset.run = String(run);
      detail.replaceChildren();
      appendLine(detail, r, chosen);
    }
    for (const btn of E("reviewWorkspace").querySelectorAll(
      ".pv71[aria-current]",
    ))
      btn.removeAttribute("aria-current");
    if (best)
      for (const btn of E("reviewWorkspace").querySelectorAll(
        '[data-line="' + chosen + '"][data-at="' + Math.max(0, branch) + '"]',
      ))
        btn.setAttribute("aria-current", "step");
    if (branch >= 0) E("reviewAlternative").disabled = false;
    updateSteps();
    E("note70").textContent = pending ? "" :
      "White evaluation · " +
      r.beforeText +
      " → " +
      r.afterText +
      " after " +
      r.san +
      ". " +
      r.note;
  }
  function matches(r) {
    return filter === "All" || ((filter==="Player"||r.label === filter) && (!filterSide||filterSide===r.side));
  }
  function updateSteps() {
    const atStart = chosen === 0 && mode === "before";
    E("first71").disabled = atStart && filter === "All";
    E("last71").disabled =
      chosen === rows.length - 1 && mode === "played" && filter === "All";
    E("reviewPrev").disabled =
      branch < 0 &&
      !(chosen === 0 && mode !== "before" && filter === "All") &&
      !rows.some((r, i) => i < chosen && matches(r));
    E("reviewNext").disabled =
      branch >= 0
        ? branch === rows[chosen].line.length - 1
        : mode !== "before" && !rows.some((r, i) => i > chosen && matches(r));
  }
  // Match the complete main line before moving an open review. Never
  // import another PGN, start an engine or replace an unsaved variation.
  const line286=()=>JSON.stringify([rows[0]?.fen,rows.map(r=>r.played)]);
  if(!temporary)window.addEventListener("progressLive286",({detail:{changed}})=>{
    if(window.inMatch||!changed.includes("review286")||!complete||branch>=0||
       E("gameReview").classList.contains("hidden"))return;
    const pos=JSON.parse(localStorage.getItem("gm-study"))?.review286;
    if(pos&&Number.isInteger(pos.ply)&&pos.ply!==chosen&&pos.line===line286()&&rows[pos.ply]&&matches(rows[pos.ply])){
      touched=true;select(pos.ply,false);
    }
  });
  function select(i, manual = true, showPosition = false) {
    if (!rows[i] || !matches(rows[i])) return;
    touched ||= manual;
    chosen = i;
    if(!temporary&&complete&&manual&&!window.inMatch&&!E("gameReview").classList.contains("hidden"))
      window.dispatchEvent(new CustomEvent("reviewPosition286",{detail:{line:line286(),ply:i}}));
    lens?.update(i,filterSide,filter);
    comparison?.update(filter,filterSide,chosen);
    branch = -1;
    mode = "played";
    board(rows[i]);
    list.querySelector("[aria-current]")?.removeAttribute("aria-current");
    const item = list.querySelector('[data-ply="' + i + '"]');
    item.setAttribute("aria-current", "true");
    revealMove(item);
    updateSteps();
    if (showPosition) showBoard();
  }
  function revealMove(item) {
    const box = list.getBoundingClientRect(),
      active = item.getBoundingClientRect();
    if (matchMedia("(max-width:800px)").matches) {
      // Only the top of the move list may fit below the board on a phone.
      list.scrollTop += active.top - box.top - 4;
    } else if (active.top < box.top || active.bottom > box.bottom - 28)
      list.scrollTop += active.top - box.top - (box.height - active.height) / 2;
  }
  function showBoard() {
    if (E("gameReview").classList.contains("hidden")) return;
    const rect = stage.getBoundingClientRect();
    const inset=parseFloat(getComputedStyle(stage).scrollMarginTop)||0;
    if (rect.top < inset || rect.bottom > innerHeight - 66)
      stage.scrollIntoView({ block: "start" });
  }
  function changeMode(next) {
    if (chosen < 0) return;
    touched = true;
    if (next !== mode || next !== "best") branch = -1;
    mode = next;
    board(rows[chosen]);
    if (next !== "best") revealMove(list.querySelector('[data-ply="' + chosen + '"]'));
    showBoard();
  }
  window.jump85=i=>{
    if(filter!=="All")filters[0].click();
    select(i,true,true);
  };
  const meter=E("meter70");
  meter.onclick=()=>{if(rows[chosen]?.label)changeMode(mode==="before"?"played":"before");};
  meter.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();meter.click();}};
  E("before70").onclick = () => changeMode("before");
  E("reviewAlternative").onclick = () => {
    branch = -1;
    changeMode("best");
  };
  E("played70").onclick = () => changeMode("played");
  E("flip70").onclick = () => {
    flipped = !flipped;
    changeMode(mode);
  };
  E("trainingSide").addEventListener("change", () => {
    flipped = E("trainingSide").value === "b";
    if (chosen >= 0) board(rows[chosen]);
    attachPublicShare();
    refreshReport();
  });
  E("first71").onclick = () => {
    if (filter !== "All") filters[0].click();
    select(0, true);
    changeMode("before");
  };
  E("last71").onclick = () => {
    if (filter !== "All") filters[0].click();
    select(rows.length - 1, true, true);
  };
  const prefsKey = "gm-review-display71:" + window.academyLocalProfile;
  let showMeter = true;
  try {
    const setting = temporary ? null : localStorage.getItem(prefsKey);
    if (setting !== null) showMeter = setting === "true";
  } catch {}
  function meterPreference() {
    E("eval71").setAttribute("aria-pressed", String(showMeter));
    E("meter70").hidden = !showMeter;
    stage.classList.toggle("wide71", !showMeter);
  }
  E("eval71").onclick = () => {
    showMeter = !showMeter;
    try {
      if (!temporary) localStorage.setItem(prefsKey, String(showMeter));
    } catch {}
    meterPreference();
  };
  meterPreference();
  E("filters71").onclick = () => {
    if(lens&&E("gameReview").dataset.reviewTab!=="moves"){lens.open("moves");E("reviewSummary").hidden=false;E("filters71").setAttribute("aria-expanded","true");return;}
    const summary = E("reviewSummary");
    summary.hidden = !summary.hidden;
    E("filters71").setAttribute("aria-expanded", String(!summary.hidden));
  };
  function step(delta) {
    if (branch >= 0) {
      if (branch + delta < 0) changeMode("before");
      else if (branch + delta < rows[chosen].line.length)
        walk(chosen, branch + delta);
      return;
    }
    if (mode === "before" && delta === 1) return changeMode("played");
    if (chosen === 0 && delta === -1 && filter === "All")
      return changeMode("before");
    for (let i = chosen + delta; rows[i]; i += delta)
      if (matches(rows[i])) return select(i, true, true);
  }
  E("reviewPrev").onclick = () => step(-1);
  E("reviewNext").onclick = () => step(1);
  E("reviewWorkspace").addEventListener("keydown", (e) => {
    if (
      e.altKey ||
      e.metaKey ||
      e.ctrlKey ||
      !["ArrowLeft", "ArrowRight"].includes(e.key)
    )
      return;
    e.preventDefault();
    step(e.key === "ArrowLeft" ? -1 : 1);
    if (list.contains(e.target))
      list.querySelector("[aria-current]")?.focus({ preventScroll: true });
  });
  function notation(r, k, always = false) {
    const ply = k + (r.side === "b" ? 1 : 0);
    return ply % 2
      ? always || k === 0
        ? String(+r.turn + (ply >> 1)) + "… "
        : ""
      : String(+r.turn + (ply >> 1)) + ". ";
  }
  function walk(i, k) {
    if (!rows[i]?.line[k] || !matches(rows[i])) return;
    if (i !== chosen) select(i);
    branch = k;
    mode = "best";
    touched = true;
    board(rows[i]);
    const step = list.querySelector(".pv71[aria-current]");
    if (step) {
      const box = list.getBoundingClientRect(),
        rect = step.getBoundingClientRect();
      if (matchMedia("(max-width:800px)").matches) {
        const start = step.closest(".annotation71").getBoundingClientRect().top;
        list.scrollTop += Math.max(start, rect.top - 46) - box.top;
      } else if (rect.top < box.top || rect.bottom > box.bottom)
        list.scrollTop += rect.top - box.top - box.height / 2;
    }
    showBoard();
  }
  function figurine(node, san) {
    const at = "KQRBN".indexOf(san[0]);
    if (at < 0) return;
    const piece = add(node, "span", san[0], "figure71");
    piece.dataset.symbol = "♔♕♖♗♘"[at];
    node.append(document.createTextNode(san.slice(1)));
  }
  function writeMove(node, san) {
    if (/^[KQRBN]/.test(san)) figurine(node, san);
    else node.append(document.createTextNode(san));
  }
  function appendLine(parent, r, i) {
    for (const [k, san] of r.line.entries()) {
      const btn = add(parent, "button", notation(r, k), "pv71");
      btn.dataset.line = i;
      btn.dataset.at = k;
      btn.setAttribute(
        "aria-label",
        "Engine line " + notation(r, k, true) + san,
      );
      writeMove(btn, san);
      btn.onclick = () => walk(i, k);
    }
  }
  function addMove(r, i) {
    if (!matches(r)) return;
    let pair = list.lastElementChild;
    if (pair?.dataset.number !== r.turn || pair?.dataset.break) {
      pair = add(list, "div", "", "pair70");
      pair.dataset.number = r.turn;
      add(pair, "span", r.turn, "number70");
    }
    const move = add(pair, "button", "", "moveButton70");
    move.dataset.ply = i;
    move.dataset.color = r.side;
    move.onclick = () => select(i, true, true);
    renderMove(move, r, i);
  }
  function renderMove(move, r, i) {
    move.replaceChildren();
    if (r.label) move.dataset.grade = r.label;
    const text = r.san + (symbols[r.label] || "");
    writeMove(add(move, "b", ""), text);
    add(move, "small", r.afterText || "");
    const evaluation = r.label
      ? ", " + r.label + ", White evaluation " + r.afterText
      : ", not evaluated";
    move.setAttribute("aria-label", r.number + " " + r.san + evaluation);
    if (["Brilliant","Miss","Inaccuracy","Mistake","Blunder"].includes(r.label)) {
      const pair = move.parentElement;
      // An inline explanation goes between White and Black. Keep the
      // existing black button alive if both moves were already visible.
      const following = move.nextElementSibling;
      if (following) {
        const next = pair.cloneNode(false);
        next.append(pair.firstElementChild.cloneNode(true), following);
        pair.after(next);
      }
      pair.dataset.break = "true";
      const annotation = add(pair, "div", "", "annotation71");
      annotation.dataset.grade = r.label;
      const advice = add(
        annotation,
        "button",
        r.label === "Brilliant" ? "Brilliant. " + r.reason : r.label + ". " + r.best + " was best.",
        "advice70",
      );
      advice.setAttribute(
        "aria-label",
        r.number + " " + r.san + " · " + advice.textContent,
      );
      const pv = add(annotation, "div", "", "continuation71");
      appendLine(pv, r, i);
      advice.dataset.grade = r.label;
      advice.onclick = move.onclick;
      const cp = Math.round(100*r.after*(r.side==="w"?1:-1));
      if (!temporary && ["Mistake","Blunder"].includes(r.label) && cp<0 && !["1–0","0–1","½–½"].includes(r.afterText)) {
        const button=add(annotation,"button","Create & Share Comeback Challenge","advice70");
        button.type="button";
        button.style.cssText="display:block;grid-column:1/-1;max-width:100%;white-space:normal;height:auto;padding:9px;color:#191811;background:#f1c877;border-radius:8px";
        button.onclick=async()=>{
          if(window.inMatch)return;
          button.disabled=true;
          try{
            const {create}=await import("./comeback/share.mjs");
            await create(button,{before:r.fen,played:r.played,cp,opening:r.opening});
          }catch{button.textContent="Retry sharing this position";}
          finally{button.disabled=false;}
        };
      }
    }
  }
  function applyFilter(category,side="",open=true){
    refreshVoice?.();
    if(open)lens?.open("moves");
    // Selecting a grade during practice must also reveal the game board.
    if(E("gameReview").classList.contains("try264"))
      E("gameReview").querySelector("#moment264 .bar264 button[aria-expanded=true]")?.click();
    const prior=chosen;
    filter=category;
    filterSide=side;
    list.replaceChildren();rows.forEach(addMove);
    refreshCounts();
    select(prior>=0&&matches(rows[prior])?prior:rows.findIndex(matches),true,open&&category!=="Player");
    if(side&&category!=="Player")list.querySelector("[aria-current]")?.focus({preventScroll:true});
  }
  for (const b of filters)b.onclick=()=>applyFilter(b.dataset.filter);
  function refreshCounts() {
    for (const b of filters) {
      const category = b.dataset.filter;
      const n =
        category === "All"
          ? rows.length
          : rows.filter((r) => r.label === category).length;
      const badge=b.querySelector("strong");
      if(badge.textContent!==String(n))badge.textContent=n;
      if(b.disabled !== (n===0))b.disabled=(n===0);
      const pressed=String(!filterSide&&filter===category);
      if(b.getAttribute("aria-pressed")!==pressed)b.setAttribute("aria-pressed",pressed);
    }
    updateSteps();
  }
  function preferred() {
    const side = E("trainingSide").value;
    for (const label of ["Blunder", "Miss", "Mistake", "Inaccuracy"]) {
      const own = rows.findIndex((r) => r.label === label && r.side === side);
      if (own !== -1) return own;
      const any = rows.findIndex((r) => r.label === label);
      if (any !== -1) return any;
    }
    return 0;
  }
  function replay(moves) {
    // A validated PGN is enough to replay the whole game. Leave the scores,
    // best lines and training record empty until Stockfish supplies them.
    rows = moves.map(m => {
      const turn = m.before.split(" ")[5];
      return {
        turn, side: m.color, san: m.san, fen: m.before, played: m.lan,
        number: turn + (m.color === "w" ? "." : "…"), line: [],
      };
    });
    E("reviewWorkspace").hidden = false;
    setup(false);
    rows.forEach(addMove);
    refreshCounts();
    select(0, false);
  }
  function display(i) {
    const r = rows[i];
    if (filter === "All") {
      const button = list.querySelector('[data-ply="' + i + '"]');
      renderMove(button, r, i);
    } else if (matches(r)) addMove(r, i);
    refreshCounts();
    if (!touched) {
      const pick = preferred();
      if (chosen !== pick) return select(pick, false);
    }
    // Preserve a manually selected move and board orientation as scores arrive.
    if (chosen === i) board(r,true);
  }
  E("reviewStart").onclick = () => startReview(undefined,requestedFull && variant.value==="full");
  async function startReview(id,full=false,onlineId=id,ply) {
    if (window.inMatch) return;
    reset();
    const token = run;
    chooseEngine(full);
    analyzedEngine=full?"Full":"Lite";
    const title="Stockfish 19 "+analyzedEngine;
    analyzed = input.value;
    analyzedDepth = effectiveDepth();
    analyzedPV=E(temporary?"reviewLines123":"pv84").value||"1";
    variant.disabled = E("reviewLines123").disabled = E("depth").disabled = input.disabled = E("reviewStart").disabled = true;
    E("reviewStop").hidden = E("reviewStop").disabled = false;
    try {
      status("Opening game…");
      const [{Chess},{reviewRoot,reviewCollector},{grade266},ui]=await reviewModules();
      if (token !== run) return;
      ChessRules = Chess;
      mountComparison266=ui.mountComparison266;
      const game = new Chess();
      if (E("reviewPGN").value.length > 100000)
        throw Error("PGN exceeds 100,000 characters.");
      game.loadPgn(analyzed);
      headers = game.getHeaders();
      comments=Object.fromEntries(game.getComments().map(({fen,comment})=>[fen,comment]));
      let moves = game.history({ verbose: true });
      if (!moves.length) throw Error("Paste a PGN containing moves first.");
      if (moves.length > 600) throw Error("Review supports up to 600 half-moves.");
      const cacheID=JSON.stringify(["analysis266","stockfish@19.0.2",analyzedEngine,moves[0].before,moves.map(m=>m.lan),analyzedDepth,analyzedPV]);
      const hit=cache().find(c=>c?.id===cacheID&&c.rows?.length===moves.length&&
        c.rows.every((r,i)=>r?.label && r.played===moves[i].lan && r.fen===moves[i].before));
      if(hit){
        rows=hit.rows;E("reviewWorkspace").hidden=false;setup(false);rows.forEach(addMove);
        refreshCounts();select(preferred(),false);
        finish(true,onlineId);
        if(Number.isInteger(ply))window.jump85(ply);
        return;
      }
      replay(moves);
      if(Number.isInteger(ply))window.jump85(ply);
      await analyzeLine({Chess,reviewRoot,reviewCollector,grade266,moves,rows,full,title,
        analyzedDepth,analyzedPV,status,display,active:()=>token===run,
        session:{set worker(value){worker=value},set cancelWait(value){cancelWait=value}}});
      if(token!==run)return;
      storeReview(cacheID);
      finish(false,onlineId);
    } catch (e) {
      if (token!==run)return;
      stop();
      if(full && rows.length){chooseEngine(false);setup(true);}
      status((e.message || "Could not review the game.")+(full && rows.length?" Select Analyze game to retry with Lite.":""));
      if (chosen >= 0 && !rows[chosen].label) board(rows[chosen]);
    }
  }
  // Both views use the same searches and grading. A result preview has its
  // own worker and never edits the review form or records a training event.
  async function analyzeLine({Chess,reviewRoot,reviewCollector,grade266,moves,rows,full,title,
      analyzedDepth,analyzedPV,status,display,active,session}){
      const catalog=openingLine(moves,Chess,active);
      status("Loading "+title+(full?" · About 99 MB on first use":" · About 1.9 MB on first use"));
      let w, size=1, retried=false;
      function wait(command, match, ms = 20000) {
        return new Promise((resolve, reject) => {
          const timer = setTimeout(
            () => reject(Object.assign(Error("Engine timed out."),{timedOut:true})),
            ms,
          );
          session.cancelWait = () => {
            clearTimeout(timer);
            reject(Error("Review stopped."));
          };
          w.onerror = w.onmessageerror = () => {
            clearTimeout(timer);
            reject(Error("Engine could not load."));
          };
          w.onmessage = (e) => {
            let line = String(e.data).trim();
            if (match(line)) {
              clearTimeout(timer);
              session.cancelWait = null;
              resolve(line);
            }
          };
          w.postMessage(command);
        });
      }
      async function startEngine(){
        if(!active())throw Error("Review stopped.");
        size=1;
        w = session.worker = gmStockfish.open("./assets/sf19/stockfish-19-"+(full?"":"lite-")+"single.js");
        let name="";
        await wait("uci", (s) => {
          if(s.startsWith("id name "))name=s.slice(8);
          return s==="uciok";
        },full?180000:60000);
        if(name!==(full?"Stockfish 19 WASM":"Stockfish 19 Lite WASM"))throw Error("Unexpected engine version. Reload the Academy.");
        w.postMessage("setoption name Skill Level value 20");
        await wait("isready", (s) => s === "readyok");
        w.postMessage("ucinewgame");
      }
      async function recover(error){
        if(full||retried||!error.timedOut||!active())throw error;
        retried=true;
        session.cancelWait=null;
        w.onmessage=w.onerror=w.onmessageerror=null;
        w.terminate();
        status("Restarting Stockfish Lite…");
        await startEngine();
      }
      try { await startEngine(); } catch(error){ await recover(error); }
      const theory=await catalog;
      if(!active())return;

      async function evaluate(fen, root, forced = "") {
        try { return await search(fen,root,forced); }
        catch(error){
          await recover(error);
          if(!active())throw Error("Review stopped.");
          return search(fen,root,forced);
        }
      }
      async function search(fen,root,forced){
        const collector=reviewCollector(fen,Number(analyzedDepth),Number(analyzedPV),forced);
        const target=collector.count;
        if(size!==target){
          w.postMessage("setoption name MultiPV value "+target);
          size=target;
        }
        // Send the original starting position and the played history, not
        // merely the current FEN. Stockfish can then account for repetition.
        w.postMessage(root);
        const result=await wait("go depth "+Number(analyzedDepth)+(forced?" searchmoves "+forced:""),
          collector.observe,target>3?180000:60000);
        return collector.finish(result,!forced);
      }
      const initialFen=moves[0].before,past=[];
      for (let i = 0; i < moves.length; i++) {
        if (!active()) return;
        let m = moves[i],
          played = m.from + m.to + (m.promotion || "");
        status(`${title} · Depth ${analyzedDepth} · Move ${i + 1} of ${moves.length}`);
        const root=reviewRoot(initialFen,past);
        let prev = await evaluate(m.before,root);
        if (!active()) return;
        let next = played === prev.u ? prev : await evaluate(m.before,root,played);
        if (!active()) return;
        let loss = Math.max(0, prev.score - next.score),
          book = loss<0.65 && i<theory.length && !m.san.endsWith("#") && !(prev.mate>0);
        let note="";
        const {variation,legalCount}=prev;
        const after = new Chess(m.after);
        const checkmate=after.isCheckmate(),stalemate=after.isStalemate(),draw=after.isDraw();
        let reply;
        let reason =
          played === prev.u
            ? "Matches Stockfish’s top choice."
            : prev.best + " was best.";
        if (checkmate)
          reason =
            "Checkmate. " + (m.color === "w" ? "White" : "Black") + " wins.";
        else if (stalemate) reason = "Stalemate. The game is drawn.";
        else {
          reply = after.moves().find(san => san.endsWith("#"));
          if (reply) reason += " " + m.san + " allows " + reply + ".";
          else if (
            after.isAttacked(m.to, after.turn()) &&
            !after.isAttacked(m.to, m.color)
          )
            note +=
              " The moved piece is attacked and has no direct defender. Check whether tactics justify leaving it there.";
        }
        const {label,quality,reason:explanation}=grade266({
          prev,next,played,move:m,book,legalCount,
          highlight:window.academyBrilliance?.(moves,i),
          checkmate,stalemate,draw
        });
        if(label==="Opening theory"){
          reason="Follows a known line in "+theory.name+".";
          note="Opening line · "+theory.name+note;
        }
        if(explanation)reason=explanation;
        if(label==="Brilliant"||label==="Forced")note="";
        const needsReview=["Inaccuracy","Mistake","Miss","Blunder"].includes(label);
        // The played position is already known from the validated PGN.
        // Compute the alternative once, only when the two moves differ.
        const position=played===prev.u?after:new Chess(m.before);
        const recommended=played===prev.u?null:position.move({
          from:prev.u.slice(0,2),to:prev.u.slice(2,4),promotion:prev.u[4]
        });
        let refutation=null;
        if(needsReview && played!==prev.u){
          const uci=next.pv.trim().split(/\s+/);
          if(uci[0]===played&&uci[1]){
            try{refutation=new Chess(m.after).move(uci[1]).lan;}catch{}
          }
          const why=position.isCheckmate()?"ends the game immediately":
            recommended.captured?"takes the "+openingPieceNames[recommended.captured]+" on "+recommended.to:
            recommended.promotion?"promotes the pawn":
            recommended.san.includes("+")?"forces the opponent to answer check":
            reply && !position.moves().some(s=>s.endsWith("#"))?"prevents mate in one":
            recommended.from===m.from && !position.isAttacked(recommended.to,position.turn()) && after.isAttacked(m.to,after.turn())?
            "keeps the "+openingPieceNames[recommended.piece]+" off an attacked square":"";
          if(why)reason+=" "+prev.best+" "+why+".";
          else if(variation.length>=3)reason+=" After "+prev.best+" "+variation[1]+", you have "+variation[2]+".";
        }
        let sign = m.color === "w" ? 1 : -1;
        const turn = m.before.split(" ")[5];
        const resultText = (ev, mate, drawn) => {
          if (mate) return sign === 1 ? "1–0" : "0–1";
          if (drawn) return "½–½";
          // Stockfish scores are relative to the player who moves at the root.
          // A winning side just used one move of its forced mate.
          return scoreText(
            ev.score * sign,
            ev.mate === null
              ? null
              : (ev.mate > 0 ? ev.mate - 1 : ev.mate) * sign,
          );
        };
        const afterText=resultText(next,checkmate,draw);
        rows[i] = {
          turn,
          side: m.color,
          reason,
          line: variation,
          candidates:prev.lines,refutation,
          beforeText: scoreText(
            prev.score * sign,
            prev.mate === null ? null : prev.mate * sign,
          ),
          afterText,
          bestText: recommended?resultText(prev,position.isCheckmate(),position.isDraw()):afterText,
          number: turn + (m.color === "w" ? "." : "…"),
          san: m.san,
          label,quality,needsReview,
          loss,
          best: prev.best,
          bestU: prev.u,
          reply: moves[i + 1]?.san || "",
          pv: variation.slice(0, 3).join(" "),
          played,
          fen: m.before,
          opening: theory.length && theory.length<=i+1 ? theory.name : "",
          before: prev.score * sign,
          after: next.score * sign,
          note,
        };
        display(i);past.push(played);
      }
  }
  if(!temporary)window.academyFinishReview=async(position,signal,status)=>{
    const active=()=>!signal.aborted&&!window.inMatch;
    if(!active())return;
    const moves=position.history({verbose:true});
    if(!moves.length||moves.length>600)throw Error("Review unavailable");
    const analyzedDepth=effectiveDepth(), analyzedPV=E("pv84").value||"1";
    const id=JSON.stringify(["analysis266","stockfish@19.0.2","Lite",moves[0].before,moves.map(m=>m.lan),analyzedDepth,analyzedPV]);
    const [{Chess},{reviewRoot,reviewCollector},{grade266},{counts266}]=await reviewModules();
    if(!active())return;
    const hit=cache().find(c=>c?.id===id&&c.rows?.length===moves.length&&
      c.rows.every((r,i)=>r?.label&&r.played===moves[i].lan&&r.fen===moves[i].before));
    const line=hit?.rows||[],session={};
    const cancel=()=>{
      session.cancelWait?.();
      session.worker?.terminate();
      session.cancelWait=session.worker=null;
    };
    signal.addEventListener("abort",cancel,{once:true});
    try{
      if(!hit)await analyzeLine({Chess,reviewRoot,reviewCollector,grade266,moves,rows:line,
        full:false,title:"Stockfish",analyzedDepth,analyzedPV,status,display:()=>{},active,session});
      if(!active()||line.length!==moves.length)return;
      if(!hit)storeReview(id,line);
      return {players:counts266(line),line};
    }finally{
      signal.removeEventListener("abort",cancel);
      cancel();
    }
  };
  function report204(id){
    if(temporary||!id||!rows.length||rows.some(r=>!r.label))return;
    const detail={game:id,moves:rows.map(r=>r.played),w:0,b:0};
    for(const row of rows)if(row.label==="Blunder")detail[row.side]++;
    window.dispatchEvent(new CustomEvent("reviewMilestone204",{detail}));
  }
  function saveReview250(cached){
    if(temporary||!rows.length||!rows.every(r=>r.label))return;
    const side=E("trainingSide").value;
    if(side!=="w"&&side!=="b")return;
    window.dispatchEvent(new CustomEvent("completed246",{detail:{rows,side,cached,depth:analyzedDepth,elo:headers[side==="w"?"WhiteElo":"BlackElo"],result:headers.Result,engine:analyzedEngine}}));
  }
  function attachPublicShare() {
    if (temporary || !complete) return;
    publicShare?.remove();
    const source = rows, side = E("trainingSide").value, pgn = input.value;
    import("./src/growth/memberReview.js").then(({memberShare}) => {
      if (rows !== source || !complete || window.inMatch || side !== E("trainingSide").value || input.value !== pgn) return;
      publicShare?.remove();
      publicShare = memberShare(pgn,source,side,analyzedEngine,
        r=>commentary(r,"played",-1,side,ChessRules));
      E("reviewStatus").after(publicShare);
    }).catch(()=>{});
  }
  function finish(cached,onlineId) {
    report204(onlineId);
    saveReview250(cached);
      complete = true;
      if (!temporary && !cached) import("./src/growth/funnelTracker.js").then(m=>m.track("review_completed")).catch(()=>{});
      attachPublicShare();
      refreshVoice?.(true);
      E("trainingSide").dataset.result= headers.Result||"*";
      summary84();
      refreshReport();
      window.dispatchEvent(new CustomEvent("review66", { detail: rows }));
      stop();
      status(
        "Review complete · Stockfish 19 "+analyzedEngine+" · " +
          rows.length +
          (rows.length === 1
            ? " move analyzed · Depth "
            : " moves analyzed · Depth ") +
          analyzedDepth + (cached?" · Cached":""),
      );
      if (!touched && !E("gameReview").classList.contains("hidden") && !E("gameReview").classList.contains("try264")) {
        const mobile = matchMedia("(max-width:800px)").matches;
        revealMove(list.querySelector("[aria-current]"));
        const anchor = mobile ? stage : E("gameReview");
        if (
          mobile ||
          stage.getBoundingClientRect().bottom > innerHeight ||
          anchor.getBoundingClientRect().top < 0
        )
          anchor.scrollIntoView({ block: "start" });
      }
  }
  // Analysis is disposable. Bound the entire cache and never evict progress.
  const cacheKey="gm84:"+window.academyLocalProfile+":cache";
  function cache(){
    if (temporary) return [];
    try{const data=JSON.parse(localStorage.getItem(cacheKey));if(Array.isArray(data))return data;}catch{}
    return [];
  }
  function storeReview(id,rowsToCache=rows){
    if (temporary) return;
    const entries=[{id,rows:rowsToCache},...cache().filter(c=>c?.id!==id)].slice(0,6);
    while(entries.length){
      try{
        const data=JSON.stringify(entries);
        if(data.length<700000){localStorage.setItem(cacheKey,data);return;}
      }catch{}
      entries.pop();
    }
  }
  async function openingLine(moves,Chess,active){
    let match={length:0};
    if(moves[0].before!==new Chess().fen())return match;
    try{
      const {openings}=await import("./library-data.js?v=76");
      const entries=await openings();
      let deadline=performance.now()+5;
      for(const {name,pgn} of entries){
        if(performance.now()>=deadline){
          if(globalThis.scheduler?.yield)await globalThis.scheduler.yield();
          else await new Promise(resolve=>setTimeout(resolve,0));
          if(!active())return match;
          deadline=performance.now()+5;
        }
        const line=pgn.replace(/\d+\.\s*/g,"").trim().split(/\s+/);
        if(line.length<=match.length)continue;
        let i=0;
        while(i<line.length && line[i]===moves[i]?.san)i++;
        if(i>match.length || (i===line.length&&i===match.length))match={name:i===line.length?name:"the opening catalogue",length:i};
      }
    }catch{} // Reviews also work without the optional opening catalogue.
    return match;
  }
  function summary84(){
    const root=E("performance84"),both=E("both84"),miss=E("missed84");
    root.hidden=false;both.replaceChildren();miss.replaceChildren();
    comparison=mountComparison266({root:both,summary:E("reviewSummary"),rows,headers,depth:analyzedDepth,apply:applyFilter});
    comparison.update(filter,filterSide,chosen);
    const lost=rows.map((r,i)=>({r,i})).filter(({r})=>r.needsReview&&r.played!==r.bestU).sort((a,b)=>b.r.loss-a.r.loss);
    root.querySelector("summary").textContent=lost.length ?
      "Missed opportunities · "+lost.length : "How accuracy works";
    if(!lost.length) add(miss,"p","No significant opportunities missed at this depth.");
    if(lost.length>5) add(miss,"small","Five biggest opportunities across both sides");
    for(const {r,i} of lost.slice(0,5)){
      const b=add(miss,"button",r.number+" "+r.san+(symbols[r.label]||"")+" · Try "+r.best);
      b.onclick=()=>{if(filter!=="All")filters[0].click();select(i,true,true);};
    }
  }
})();
