// Keep normal document flow for menus, setup, and the full-page view.
(() => {
  const mobile = matchMedia('(max-width: 760px), (max-height: 500px) and (max-width: 960px)');
  const compactMatch = matchMedia('(max-width: 980px)');
  const body = document.body;
  const daily = body.classList.contains('puzzle201');
  const candidates = daily ? ['board'] : ['studyBoard','board','ctboard','rushBoard','liveBoard'];
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.id = 'fit203';
  toggle.hidden = true;
  body.append(toggle);
  let current, expanded = false;
  const match=(globalThis.academyViews ?? document).getElementById("match");
  if(match){
    const desk=match.querySelector(".matchDesk191");
    const close=document.createElement("button"),resume=document.createElement("button");
    close.type=resume.type="button";
    close.id="closeMatch297";
    close.textContent="×";
    close.title="Close match view";
    close.setAttribute("aria-label",close.title);
    resume.id="resumeMatch297";
    resume.textContent="Return to game · Clock running";
    resume.hidden=true;
    close.hidden=true;
    body.append(close);
    desk.prepend(resume);
    setupMatchRoom300(match,desk);
    function placeClose(){
      close.hidden=match.hidden || !match.isConnected || !match.closest('main > section:not(.hidden,[hidden])') || match.hasAttribute("data-minimized");
    }
    new MutationObserver(placeClose).observe(match,{attributes:true,attributeFilter:["hidden"]});
    window.addEventListener("visit",()=>queueMicrotask(placeClose));
    placeClose();
    function restore(){
      match.removeAttribute("data-minimized");
      resume.hidden=true;
      placeClose();
    }
    close.onclick=()=>{
      if(!window.inMatch){
        window.page("home");
        return;
      }
      match.setAttribute("data-minimized","");
      close.hidden=true;
      resume.hidden=false;
      resume.focus({preventScroll:true});
    };
    resume.onclick=()=>{restore();close.focus({preventScroll:true})};
    new MutationObserver(()=>{
      if(!window.inMatch || match.hidden)restore();
    }).observe(match.querySelector("#gameActions"),{attributes:true,attributeFilter:["data-live-key148"]});
    window.addEventListener("identityChanged",restore);
    window.addEventListener("visit",({detail})=>{if(detail!=="online")restore()});
  }

// Keep board, clocks and action nodes in place across reconnects and resizes.
function setupMatchRoom300(match,desk){
  const moves=desk.querySelector("#liveMoves");
  const rules=desk.querySelector("#rules");
  const actions=desk.querySelector("#gameActions");
  const header=document.createElement("strong");
  header.className="format300";
  match.append(header);
  function format(){
    const label=rules.textContent;
    header.textContent=label+(/^Rated\b/.test(label)&&actions.dataset.liveKey148?" · Elo at stake":"");
  }
  new MutationObserver(format).observe(rules,{childList:true,characterData:true,subtree:true});
  format();

  // Leave the original SAN string available for narrow views and screen readers.
  const list=document.createElement("ol");
  list.className="score300";
  list.setAttribute("aria-label","Moves by White and Black");
  list.tabIndex=0;
  moves.after(list);
  function score(){
    const parts=moves.textContent.trim().split(/\s+/).filter(s=>s&&!/^\d+\.$/.test(s));
    const rows=document.createDocumentFragment();
    let start=0;
    while(start<parts.length){
      const row=list.children[start/2];
      if(!row || row.children[1].textContent!==parts[start] ||
        row.children[2]?.textContent!==parts[start+1])break;
      start+=2;
    }
    while(list.children.length>start/2)list.lastElementChild.remove();
    for(let i=start;i<parts.length;i+=2){
      const row=document.createElement("li");
      for(const value of [String(1+i/2)+".",...parts.slice(i,i+2)]){
        const cell=document.createElement("span");
        cell.textContent=value;
        row.append(cell);
      }
      rows.append(row);
    }
    list.append(rows);
    list.scrollTop=list.scrollHeight;
  }
  new MutationObserver(score).observe(moves,{childList:true,characterData:true,subtree:true});
  score();
  const note=desk.querySelector("#clockInfo");
  const clock=document.createElement("details");
  clock.className="clock300";
  const clockLabel=document.createElement("summary");
  clockLabel.textContent="Clock and draw rules";
  note.before(clock);
  clock.append(clockLabel,note);
  const analysis=document.createElement("details");
  analysis.className="analysis300";
  const summary=document.createElement("summary");
  summary.textContent="Analysis";
  const info=document.createElement("p");
  analysis.append(summary,info);
  clock.before(analysis);
  function updateAnalysis(){
    format();
    const review=actions.querySelector("[data-review300]");
    info.textContent=review?"Open Game Review to explore critical moves and engine lines.":"Engine analysis unlocks after a completed game.";
    if(review){
      const open=document.createElement("button");
      open.type="button";
      open.textContent="Open Game Review";
      open.onclick=()=>{if(review.parentNode===actions)review.click()};
      info.append(document.createElement("br"),open);
    }
  }
  new MutationObserver(updateAnalysis).observe(actions,{childList:true,attributes:true,attributeFilter:["data-live-key148"]});
  updateAnalysis();
  const settings=document.createElement("button");
  settings.type="button";
  settings.className="settings300";
  settings.textContent="Board settings";
  settings.onclick=()=>match.querySelector("[data-appearance233]").click();
  actions.after(settings);

  // Right-drag remains available directly on the board. Reuse the same
  // control when reopening Studio so a pending two-tap annotation can cancel.
  const annotate=document.createElement("button");
  annotate.type="button";
  annotate.dataset.drawFor="liveBoard";
  annotate.setAttribute("aria-pressed","false");
  annotate.textContent="Draw arrow";
  window.addEventListener("click",event=>{
    if(!match.contains(event.target)||!event.target.closest("[data-appearance233]"))return;
    const studio=document.querySelector("#appearance233[open]");
    if(!studio || studio.contains(annotate))return;
    const section=document.createElement("section");
    section.className="annotation300";
    section.setAttribute("aria-label","Annotations");
    const hint=document.createElement("small");
    hint.textContent="Annotations · Right-drag on the board, or choose Draw arrow and tap two squares.";
    section.append(annotate,hint);
    studio.querySelector(".header233").after(section);
    annotate.onclick=()=>studio.close();
  });

  // Paint one mouse hover square without changing the board's hit targets.
  const panel=match.querySelector("#boardPanel");
  let hover;
  function clear(){
    hover?.classList.remove("hover300");
    hover=null;
  }
  panel.addEventListener("pointermove",event=>{
    if(event.pointerType!=="mouse" || event.buttons){clear();return}
    const board=event.target.closest("cg-board");
    if(!board){clear();return}
    if(board!==hover){clear();hover=board;board.classList.add("hover300")}
    const rect=board.getBoundingClientRect();
    const square=n=>Math.max(0,Math.min(7,Math.floor(n*8)))*12.5+"%";
    board.style.setProperty("--col300",square((event.clientX-rect.left)/rect.width));
    board.style.setProperty("--row300",square((event.clientY-rect.top)/rect.height));
  },{passive:true});
  panel.addEventListener("pointerout",e=>{if(hover&&(!(e.relatedTarget instanceof Node)||!hover.contains(e.relatedTarget)))clear()});
  panel.addEventListener("pointerdown",clear);
}

  function sync() {
    const board = (mobile.matches || compactMatch.matches) && !body.matches('.locked81,[hidden],[data-focus84]') &&
      [...candidates.map(id => (globalThis.academyViews ?? document).getElementById(id)),(globalThis.academyViews ?? document).querySelector('main > .extra78:not(.hidden) .playArea78 .board')].find(b => b && (mobile.matches || b.id === 'liveBoard') &&
        (daily || b.closest('main > section:not(.hidden,[hidden])')) &&
        (b.id !== 'liveBoard' || b.closest('#match:not([hidden])')) &&
        (b.id !== 'rushBoard' || b.closest('.running88')));
    const pane = board && board.closest('.layout,.rushWrap88,.play');
    if (current !== pane) {
      current?.removeAttribute('data-fit203');
      current = pane || undefined;
      expanded = false;
    }
    toggle.hidden = !pane;
    toggle.textContent = expanded ? 'Fit board' : 'Full page';
    document.documentElement.toggleAttribute('data-play203', !!pane && !expanded);
    if (!pane) return;
    if (expanded) {
      pane.removeAttribute('data-fit203');
      if (pane.previousElementSibling !== toggle) pane.before(toggle);
    }
    else {
      if (toggle.parentNode !== body) body.append(toggle);
      pane.dataset.fit203 = board.id || 'drill';
    }
  }
  toggle.onclick = () => {
    expanded = !expanded;
    sync();
    if (expanded) toggle.scrollIntoView({block:"center"});
    else window.scrollTo(0,0);
  };
  const observer = new MutationObserver(sync);
  for (const node of (globalThis.academyViews ?? document).querySelectorAll('body,main > section,#match,#rushMode'))
    observer.observe(node,{attributes:true,attributeFilter:['class','hidden','disabled','data-focus84']});
  const drillObserver=new MutationObserver(sync);
  for (const section of (globalThis.academyViews ?? document).querySelectorAll('main > .extra78'))
    drillObserver.observe(section,{childList:true});
  const rush = (globalThis.academyViews ?? document).getElementById('rushBoard');
  if (rush) observer.observe(rush,{childList:true});
  mobile.addEventListener('change',sync);
  compactMatch.addEventListener('change',sync);
  sync();
})();