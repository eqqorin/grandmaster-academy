export function mountHeader(panel, el, pool, estimate, setPre) {
  const bar=document.createElement("div");
  bar.id="matchHeadMH";
  bar.hidden=true;
  bar.setAttribute("role","group");
  bar.setAttribute("aria-label","Match information");
  bar.innerHTML=`
    <button type="button" popovertarget="mhMenu"><strong></strong><span></span></button>
    <span class="mhOdds"></span>
    <span class="mhState" role="status"></span>
    <button type="button" popovertarget="mhMenu" aria-label="Match settings">
      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 7h4m4 0h12M2 17h12m4 0h4"/><circle cx="8" cy="7" r="2"/><circle cx="16" cy="17" r="2"/></svg>
    </button>
    <div id="mhMenu" popover="auto" role="group" aria-label="Match settings and details">
      <b>Match ID · Copy</b><button type="button" class="mhCopy"></button>
      <output></output><p></p>
      <label>Game sounds<input type="checkbox"></label>
      <label>Coordinates<input type="checkbox"></label>
      <label>Legal moves<input type="checkbox" autocomplete="off" checked></label>
      <label>Last move<input type="checkbox" autocomplete="off" checked></label>
      <label>Premoves<input type="checkbox" checked></label>
      <button type="button" data-club-sync hidden>Reconnect</button>
      <button type="button" data-club-focus>Focus board</button>
      <button type="button" data-club-motion>Piece movement</button>
      <button type="button" data-mh-appearance>Board, pieces &amp; sound</button>
    </div>`;
  const [identity,odds,state,gear,menu]=bar.children;
  const copy=menu.querySelector(".mhCopy"), note=menu.querySelector("output");
  const [audio,coords,legal,last,pre]=menu.querySelectorAll("input");
  let key,id,expires=0,ticket=0,busy=false;
  function close(){
    if(menu.hidePopover)menu.hidePopover();
    else menu.hidden=true;
  }
  function place(){
    const r=gear.getBoundingClientRect();
    menu.style.right=Math.max(8,innerWidth-r.right)+"px";
    menu.style.top=Math.max(8,Math.min(r.bottom+4,innerHeight-menu.offsetHeight-8))+"px";
  }
  const resync=menu.querySelector("[data-club-sync]");
  resync.onclick=()=>{
    if(!resync.hidden && navigator.onLine){close();el("reconnect")?.click()}
  };
  const focusBoard=menu.querySelector("[data-club-focus]");
  const motion=menu.querySelector("[data-club-motion]");
  const movement=()=>el("motion85");
  function syncControls(){
    focusBoard.hidden=!el("focusOnline84");
    focusBoard.textContent=document.body.dataset.focus84==="online"?"Exit focus":"Focus board";
    const field=movement();
    motion.hidden=!field;
    if(field)motion.textContent="Movement · "+field.selectedOptions[0]?.textContent;
  }
  focusBoard.onclick=()=>{
    close();
    el(document.body.dataset.focus84==="online"?"exit84":"focusOnline84")?.click();
  };
  motion.onclick=()=>{
    const field=movement();
    if(!field)return;
    field.selectedIndex=(field.selectedIndex+1)%field.options.length;
    field.dispatchEvent(new Event("change",{bubbles:true}));
    syncControls();
  };
  function open(){
    syncControls();
    audio.checked=el("soundEnabled").checked;
    coords.checked=el("coordChoice").value==="on";
    note.textContent="";
    place();
  }
  if(!menu.showPopover){
    menu.hidden=true;
    for(const b of [identity,gear])b.onclick=()=>{
      menu.hidden=!menu.hidden;
      if(!menu.hidden)open();
    };
    document.addEventListener("pointerdown",e=>{if(!menu.hidden&&!bar.contains(e.target))close()});
    document.addEventListener("keydown",e=>{if(!menu.hidden&&e.key==="Escape")close()});
  }
  menu.addEventListener("toggle",e=>{if(e.newState==="open")open()});
  window.addEventListener("resize",()=>{if(menu.offsetHeight)place()});
  menu.querySelector("[data-mh-appearance]").addEventListener("click",()=>{
    close();
    panel.querySelector(".playerStrip [data-appearance233]")?.click();
  });
  audio.onchange=()=>{if(audio.checked!==el("soundEnabled").checked)el("soundEnabled").click()};
  coords.onchange=()=>{
    const control=el("coordChoice");
    control.value=coords.checked?"on":"off";
    control.dispatchEvent(new Event("change",{bubbles:true}));
  };
  // Restore only presentation. Never replay a change event or touch the move queue.
  const owner=window.academyLocalProfile;
  const member=typeof owner==="string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(owner);
  function visual(field,name,hiddenClass){
    const key=member ? "gm-match-visual-v1:"+owner+":"+name : null;
    const apply=()=>panel.classList.toggle(hiddenClass,!field.checked);
    field.checked=true;
    if(key)try{field.checked=window.localStorage.getItem(key)!=="0"}catch{/* use the default */}
    apply();
    field.onchange=()=>{
      apply();
      if(key)try{window.localStorage.setItem(key,field.checked?"1":"0")}catch{/* page only */}
    };
  }
  visual(legal,"legal","mhNoLegal");
  visual(last,"last","mhNoLast");
  pre.onchange=()=>setPre(pre.checked);
  copy.onclick=async()=>{
    const current=id;
    try{
      await navigator.clipboard.writeText(current);
      if(id===current)note.textContent="Match ID copied";
    }catch{
      if(id!==current)return;
      const range=document.createRange();
      range.selectNodeContents(copy);
      const selection=window.getSelection();
      selection?.removeAllRanges();selection?.addRange(range);
      note.textContent="Copy the selected ID manually";
    }
  };
  panel.prepend(bar);
  const match=panel.closest("#match");
  if(match)new MutationObserver(()=>{
    if(match.hidden||match.hasAttribute("data-minimized"))close();
  }).observe(match,{attributes:true,attributeFilter:["hidden","data-minimized"]});
  window.addEventListener("pagehide",close);
  function updateStatus(next){
    if(bar.hidden)return;
    resync.hidden=!["recovering","offline","polling"].includes(next.state) || !el("reconnect");
    resync.disabled=!navigator.onLine;
    if(state.dataset.mode!==next.state){
      state.dataset.mode=next.state;
      state.textContent=({live:"Live",polling:"Synced",confirming:"Sending",recovering:"Syncing",offline:"Offline",finished:"Final"})[next.state]||next.text;
    }
    const detail=[next.text,next.details].filter(Boolean).join(" · ");
    if(state.title!==detail){
      state.title=detail;
      menu.querySelector("p").textContent=detail;
    }
  }
  function render(game){
    const current=game&&!game.waiting&&game.result!=="cancelled";
    const next=current?[game.id,game.side,game.rated,game.seconds,game.inc,game.result,game.delta].join(":"):"";
    if(next!==key){
      key=next;ticket++;busy=false;expires=0;
      if(!bar.hidden)close();
      bar.hidden=!current;
      if(!current)return;
      id=game.id;
      const type=game.pool||pool(game.seconds,game.inc);
      const s=game.seconds;
      const time=s>=86400?s/86400+"d":(Math.floor(s/60)+(s%60?":"+String(s%60).padStart(2,"0"):""))+"+"+game.inc;
      identity.firstElementChild.textContent=type+" "+time;
      identity.lastElementChild.textContent=(game.rated?"Rated":"Casual")+" · #"+id.slice(0,6);
      identity.title="Match "+id;
      identity.setAttribute("aria-label",type+" "+time+" · "+identity.lastElementChild.textContent+" · Match details");
      copy.textContent=id;
      copy.setAttribute("aria-label","Copy match ID "+id);
      odds.textContent="";
      odds.removeAttribute("title");
      if(game.rated&&game.result&&Number.isFinite(game.delta))
        odds.textContent=delta(game.delta*(game.side==="w"?1:-1))+" Elo";
    }
    if(!current||!game.rated||game.result||busy||Date.now()<expires||navigator.onLine===false)return;
    const request=++ticket;
    busy=true;
    if(!odds.textContent)odds.textContent="Elo …";
    estimate(id).then(data=>{
      if(request!==ticket)return;
      if(!data||![data.win,data.draw,data.loss].every(Number.isInteger))throw Error();
      const labels=["Win","Draw","Loss"];
      odds.replaceChildren(...[data.win,data.draw,data.loss].map((v,i)=>{
        const cell=document.createElement("span");
        cell.textContent=labels[i][0]+" "+delta(v);
        cell.setAttribute("aria-label",labels[i]+" "+delta(v));
        cell.dataset.sign=Math.sign(v);
        return cell;
      }));
      odds.title="Estimated Elo · Win / Draw / Loss";
      expires=Date.now()+60000;
    }).catch(()=>{
      if(request!==ticket)return;
      odds.textContent="Elo —";
      odds.title="Rating estimate unavailable";
      expires=Date.now()+30000;
    }).finally(()=>{if(request===ticket)busy=false});
  }
  function delta(v){return v>0?"+"+v:String(v)}
  return {render,updateStatus};
}
