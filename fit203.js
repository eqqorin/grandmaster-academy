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