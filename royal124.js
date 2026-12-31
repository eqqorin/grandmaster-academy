import {get,save} from "./state84.js?v=84";
const el=id=>(globalThis.academyViews ?? document).getElementById(id);
const icons={
  adjust:"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  chevron:"m9 6 6 6-6 6"
};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" class="royalIcon124"><path d="'+icons[k]+'"/></svg>';
const bots=[
  ["raider","The Raider","Presses the attack with checks and captures."],
  ["guardian","The Guardian","Protects the king and trades off threats."],
  ["strategist","The Strategist","Develops quickly and fights for the center."],
  ["trickster","The Trickster","Sets traps with knights and tactical threats."]
];
const pacific=new Intl.DateTimeFormat("en-US",{timeZone:"America/Los_Angeles",year:"numeric",month:"numeric",day:"numeric"});
let cachedDay,featured;
export function dailyBot124(){
  const day=pacific.format(Date.now());
  if(day!==cachedDay){
    const [m,d,y]=day.split("/").map(Number);
    featured=bots[Math.floor(Date.UTC(y,m-1,d)/86400000)%bots.length];
    cachedDay=day;
  }
  return featured;
}
function layout124(root){
  const editor=document.createElement("dialog");
  editor.id="layout124";
  editor.setAttribute("aria-labelledby","editTitle124");
  editor.innerHTML='<form method="dialog"><header><h2 id="editTitle124">Customize home</h2><button aria-label="Close" value="cancel">×</button></header>'+
    '<p>Choose what to show on this device.</p><label>First section<select id="first124"><option value="play">Play online</option><option value="training">Daily training</option><option value="missions">Daily practice</option></select></label>'+
    '<label><input type="checkbox" name="coach"> Personal coach</label>'+
    '<label><input type="checkbox" name="recent"> Recent matches and study shortcuts</label>'+
    '<label><input type="checkbox" name="more"> Extra puzzles and practice</label>'+
    '<footer><button value="reset">Restore defaults</button><button class="primary" value="apply">Apply</button></footer></form>';
  document.body.append(editor);
  const form=editor.firstChild;
  const deck=root.querySelector(".deck78"), play=deck.querySelector(".play78");
  const lower=root.querySelector(".lower78"), plan=el("homePlan84");
  const pair=document.createElement("div");
  pair.className="pair213";
  const tools=document.createElement("div");
  tools.className="tools213";
  const group=(label,path)=>{
    const section=document.createElement("details");
    section.name="homeTools213";
    section.innerHTML='<summary><svg aria-hidden="true" viewBox="0 0 24 24" class="royalIcon124"><path d="'+path+'"/></svg><span>'+label+'</span>'+icon("chevron")+'</summary>';
    tools.append(section);
    return section;
  };
  const lessons=group("Lessons & review","M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14");
  const puzzles=group("Puzzles & practice","M12 2 22 12 12 22 2 12Z M9 12h6m-3-3v6");
  const study=document.createElement("div");
  study.className="pair213";
  study.append(el("lesson78"),el("review78"));
  deck.after(tools);
  lessons.append(study,plan);
  puzzles.append(lower);
  const bot=el("recommend78"), daily=el("today67"), archive=el("archive78");
  function placeOpponent(){
    const training=root.dataset.first124==="training";
    const compact=root.classList.contains("hide-more124");
    const live=bot.dataset.bot124==="";
    // A current game or an open challenge must remain visible without expanding a panel.
    if(!training){
      if(live){
        if(play.nextElementSibling!==bot)play.after(bot);
      }else if(compact){
        if(bot.parentElement!==puzzles)puzzles.append(bot);
      }else if(bot.parentElement!==lower.lastElementChild)lower.lastElementChild.prepend(bot);
    }
    puzzles.hidden=compact&&(training||live);
    puzzles.querySelector("summary span").textContent=compact?"Daily opponent":"Puzzles & practice";
  }
  new MutationObserver(([change])=>{
    if(change.oldValue!==bot.dataset.bot124)placeOpponent();
  }).observe(bot,{attributes:true,attributeFilter:["data-bot124"],attributeOldValue:true});
  function apply(){
    const prefs=get("home124")||{};
    const first=["missions","training"].includes(prefs.first)?prefs.first:"play";
    root.dataset.first124=el("first124").value=first;
    for(const key of ["coach","recent","more"]){
      form.elements[key].checked=prefs[key]!==false;
      root.classList.toggle("hide-"+key+"124",prefs[key]===false);
    }
    const missions=el("journey123");
    if(missions){
      if(first==="missions")deck.before(missions);
      else el("homePlan84").before(missions);
    }
    const training=first==="training";
    pair.replaceChildren(...(training?[daily,bot]:[archive,daily]));
    if(training)deck.append(pair,play,archive);
    else deck.append(play,pair);
    placeOpponent();
  }
  el("adjust124").onclick=()=>{apply();editor.returnValue="";editor.showModal();};
  editor.onclose=()=>{
    if(editor.returnValue==="apply"||editor.returnValue==="reset"){
      const choice={first:el("first124").value};
      for(const key of ["coach","recent","more"])choice[key]=form.elements[key].checked;
      save("home124",editor.returnValue==="reset"?{}:choice);
      apply();
    }
  };
  for(const event of ["visit","identityChanged","liveStart"])window.addEventListener(event,()=>{
    if(editor.open)editor.close("cancel");
  });
  window.addEventListener("academyReady",apply,{once:true});
  apply();
}
function activity124(){
  const trigger=el("live124"),panel=el("pulse124");
  let completed="",changes=0;
  function counts(){
    const online=el("royalOnline").textContent,playing=el("royalMatches").textContent;
    const good=navigator.onLine&&/\d/.test(online)&&/\d/.test(playing);
    trigger.classList.toggle("available124",good);
    el("presence124").textContent=good?online+" online · "+playing+(playing==="1"?" live game":" live games"):
      navigator.onLine?"Player activity":"Offline";
    const games=el("royalGames").textContent;
    if(good&&/\d/.test(games)){
      if(completed!==""&&completed!==games)changes=Date.now();
      completed=games;
    }
    el("games124").textContent=good?playing+(playing==="1"?" live game":" live games")+
      (completed?" · "+completed+" completed":""):"Live counts unavailable";
    el("games124").classList.toggle("changed124",good&&Date.now()-changes<45000);
    el("pulseStatus124").textContent=good?el("royalCountStatus").textContent:"Reconnect to refresh activity.";
  }
  trigger.onclick=()=>{
    panel.hidden=!panel.hidden;
    trigger.setAttribute("aria-expanded",String(!panel.hidden));
    if(!panel.hidden)counts();
  };
  el("liveGames124").onclick=()=>window.page("watch");

  el("pulsePeople124").onclick=()=>el("activityBell").click();
  window.addEventListener("identityChanged",()=>{completed="";changes=0;});
  for(const event of ["academyCounts","offline","academyReady"])window.addEventListener(event,counts);
  counts();
}
function awards124(){
  const toast=document.createElement("div");
  toast.id="award124";toast.hidden=true;toast.setAttribute("role","status");
  document.body.append(toast);

  const seen=get("earned124",[]);
  let previous,ready=false,timer,rewards=new Set(Array.isArray(seen)?seen:[]);
  function celebrate(text){
    if(document.hidden||window.inMatch||!ready)return;
    clearTimeout(timer);
    (document.querySelector("dialog[open]:last-of-type")||[...document.querySelectorAll("dialog[open]")].at(-1)||document.body).append(toast);
    toast.hidden=false;toast.textContent=text;
    if(!window.academyEco&&!matchMedia("(prefers-reduced-motion: reduce)").matches)
      toast.animate?.([{opacity:0,translate:"0 8px"},{opacity:1,translate:"0 0"}],{duration:220});
    timer=setTimeout(()=>{toast.hidden=true;toast.remove()},2850);
  }

  window.addEventListener("earned124",({detail})=>{
    if(!Array.isArray(detail?.items))return;
    const list=detail.items.filter(item=>item.kind==="frame"&&item.unlocked);
    const newItems=list.filter(item=>!rewards.has(item.id));
    const initialized=get("earned124",null)!==null;
    rewards=new Set(list.map(item=>item.id));save("earned124",[...rewards]);
    if(initialized&&newItems.length){
      const extra=newItems.length-1;
      celebrate("Unlocked · "+newItems[0].name+(extra?" +"+extra:""));
      window.buzz85?.();
    }

  });
  window.addEventListener("rushRecord124",({detail})=>{celebrate("New Tactics Trial best · "+detail+" solved");window.buzz85?.();});
  window.addEventListener("identityChanged",()=>{previous=undefined;toast.hidden=true;ready=false;});
  window.addEventListener("academyReady",()=>{ready=true;});
}
export function mountRoyal124(){
  const root=el("dashboard62"),top=root.querySelector(".top78"),ways=el("ways115");
  const gate=document.createElement("div");
  gate.id="gate124";
  top.before(gate);gate.append(top,ways);

  ways.insertAdjacentHTML("beforeend",'<button type="button" aria-controls="pulse124" aria-expanded="false" id="live124"><span id="presence124"></span>'+icon("chevron")+'</button>');
  gate.insertAdjacentHTML("beforeend",'<section id="pulse124" hidden aria-label="Live community activity"><div><h2>Community</h2><p id="games124"></p><button id="liveGames124">Watch games</button><button id="pulsePeople124">Player alerts</button></div><small id="pulseStatus124"></small></section>');
  const toggle=document.createElement("button"), extras=document.createElement("div");
  extras.id="clubTools351";
  extras.hidden=true;
  toggle.id="clubToggle351";
  toggle.type="button";
  toggle.setAttribute("aria-controls",extras.id);
  toggle.setAttribute("aria-expanded","false");
  toggle.innerHTML="<span>Club &amp; help</span>";
  toggle.onclick=()=>{
    extras.hidden=!extras.hidden;
    toggle.setAttribute("aria-expanded",String(!extras.hidden));
  };
  extras.append(...ways.querySelectorAll("[data-open115],#openSocials138,[data-jump202]"));
  ways.append(toggle,extras);
  layout124(root);activity124();awards124();
  window.addEventListener("visit",({detail})=>{
    if(window.academyEco||window.inMatch||detail==="online"||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    requestAnimationFrame(()=>{
      const section=el(detail);
      if(section?.matches("main>section:not(.hidden)"))section.animate?.([{opacity:.7},{opacity:1}],{duration:145,easing:"ease-out"});
    });
  });
}
