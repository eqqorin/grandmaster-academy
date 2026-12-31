// Reuse the visibility-filtered activity feed. Only the server can assign a seat.
export function openClub({el,rpc,quickStart,formatClock,pool,state,toggle}){
  if(document.getElementById("club346"))return;
  const owner=window.academyLocalProfile;
  const dialog=document.createElement("dialog");
  dialog.id="club346";
  dialog.setAttribute("aria-labelledby","clubTitle346");
  dialog.innerHTML=`
    <header><div><h2 id="clubTitle346">Club lobby</h2><small data-count></small></div>
      <button type="button" autofocus aria-label="Close lobby" data-close>×</button></header>
    <div class="inside346">
      <button type="button" data-cup348>Weekly Cup <span>5+3 Blitz →</span></button>
      <h3>Find a casual opponent</h3>
      <div data-fast></div>
      <label><input type="checkbox"> One-tap casual clocks on Home</label>
      <small>For this session only. Rated and Daily games still need confirmation.</small>
      <div class="line346"><h3>Open searches</h3><button data-refresh>Refresh</button></div>
      <small>Join the same matchmaking pool. Your opponent may vary.</small>
      <div data-pools></div>
      <h3>Private game</h3>
      <button data-link></button>
      <p>Send a casual 10-minute challenge</p>
      <div data-people></div>
      <p role="status"></p>
      <div class="line346"><button data-more>All modes</button><button data-watch>Watch games</button></div>
    </div>`;
  const get=s=>dialog.querySelector(s);
  const status=get('[role="status"]');
  const scope=new AbortController();
  const on=(event,fn)=>window.addEventListener(event,fn,{signal:scope.signal});
  const current=()=>dialog.open && owner===window.academyLocalProfile &&
    !window.inMatch && !el("home").classList.contains("hidden");
  const close=()=>dialog.close();
  let sending=false,loading=false;
  function ready(){
    if(!current()||sending)return false;
    if(state().active){close();window.page("online");return false}
    if(!navigator.onLine){status.textContent="Offline. Reconnect to play.";return false}
    return true;
  }
  function add(root,label,action){
    const b=document.createElement("button");
    b.type="button";b.textContent=label;b.onclick=action;
    root.append(b);
    return b;
  }
  function start(seconds,inc,rated=false,friend=false){
    if(!ready())return;
    close();
    quickStart(seconds,friend,inc,rated);
  }
  const {clock,increment,instantCasual}=state();
  get("input").checked=instantCasual;
  get("input").onchange=e=>toggle(e.target.checked);
  get("[data-close]").onclick=close;
  const cup=get("[data-cup348]");
  cup.onclick=async()=>{
    if(!ready())return;
    cup.disabled=true;
    try{
      const {openCup}=await import("./cup348.js");
      if(!current()||sending)return;
      openCup({dialog,owner,rpc,current,play:()=>start(300,3,true)});
    }catch{
      if(current())status.textContent="Couldn’t open the cup. Please try again.";
    }finally{cup.disabled=false}
  };
  get("[data-link]").textContent="Create invite link · "+formatClock(clock,increment);
  get("[data-link]").onclick=()=>start(clock,increment,false,true);
  for(const [s,i] of [[180,2],[300,3],[600,0]]){
    const b=add(get("[data-fast]"),s/60+"+"+i,()=>start(s,i));
    const sub=document.createElement("small");sub.textContent=pool(s,i);b.append(sub);
  }
  for(const [key,target] of [["more","online"],["watch","watch"]])
    get("[data-"+key+"]").onclick=()=>{if(!sending){close();window.page(target)}};
  function counts(){
    get("[data-count]").textContent=navigator.onLine ?
      el("presence124")?.textContent || "Activity unavailable" : "Offline";
  }
  function draw(){
    const root=get("[data-pools]"), {player,named}=state();
    const snapshot=window.visibleSearches85?.();
    const rows=snapshot?.filter(q=>q.until>Date.now() && (!q.handle||q.handle!==player))||[];
    const old=root.contains(document.activeElement)?document.activeElement.dataset.key:null;
    root.replaceChildren();
    if(!navigator.onLine || !snapshot){
      root.textContent="Searches unavailable. Refresh to try again.";
      return;
    }
    if(!rows.length)root.textContent="No open searches right now. Pick a clock above to start one.";
    for(const q of rows.slice(0,50)){
      const locked=!named&&(q.rated||q.seconds>=86400);
      const key=JSON.stringify([q.handle,q.seconds,q.inc,q.rated]);
      const b=add(root,"",()=>{
        if(!ready())return;
        if(q.until<=Date.now() || !window.visibleSearches85?.()?.includes(q)){
          status.textContent="That search has ended.";draw();return;
        }
        if(locked){close();window.page("online");return}
        start(q.seconds,q.inc,!!q.rated);
      });
      b.dataset.key=key;
      const title=document.createElement("span"),info=document.createElement("small");
      title.textContent=q.handle || q.n+" waiting";
      info.textContent=(q.rated?"Rated":"Casual")+" · "+formatClock(q.seconds,q.inc);
      title.append(info);
      b.append(title,locked?"Set name":q.rated?"Join rated":"Join pool");
      if(key===old)b.focus({preventScroll:true});
    }
  }
  async function challenge(handle){
    if(!ready()||loading)return;
    sending=true;
    status.textContent="Sending invitation…";
    get("[data-people]").inert=true;
    try{
      const response=await rpc("academy_match85",{task:"challenge",recipient:handle});
      if(!current())return;
      if(!response?.id||response.error)throw Error();
      close();
      window.lobby85.openNotification(response.id);
    }catch{
      if(current())status.textContent="Couldn’t confirm the invitation. Check All modes before retrying.";
    }finally{sending=false;get("[data-people]").inert=false}
  }
  async function refresh(){
    if(!ready()||loading)return;
    loading=true;
    const button=get("[data-refresh]"), people=get("[data-people]");
    button.disabled=true;
    people.textContent="Checking available players…";
    status.textContent="";
    el("refreshActivity")?.click();
    try{
      const desk=await rpc("academy_match85",{task:"desk"});
      if(!current())return;
      if(!Array.isArray(desk?.available))throw Error();
      people.replaceChildren();
      for(const handle of desk.available.filter(h=>h!==state().player).slice(0,50))
        add(people,"Challenge "+handle,()=>challenge(handle));
      if(!people.children.length)people.textContent="No players available. You can still share an invite link.";
    }catch{
      if(current())people.textContent="Player list unavailable. Try refreshing.";
    }finally{loading=false;button.disabled=false}
  }
  get("[data-refresh]").onclick=refresh;
  on("queueSnapshot",draw);
  on("academyCounts",counts);
  on("home84",()=>{if(state().active)close();else draw()});
  on("identityChanged",close);
  on("visit",e=>{if(e.detail!=="home")close()});
  on("offline",()=>{counts();draw();status.textContent="Offline. Reconnect to play."});
  on("online",()=>{counts();refresh()});
  dialog.onclose=()=>{
    scope.abort();
    dialog.remove();
    if(el("clubEntry346")?.isConnected)el("clubEntry346").focus({preventScroll:true});
  };
  document.body.append(dialog);
  dialog.showModal();
  counts();draw();refresh();
}
