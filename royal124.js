import {raceGhost124} from "./race99.js?v=124";
import {get,save} from "./state84.js?v=84";
const el=id=>document.getElementById(id);
const icons={
  adjust:"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  ghost:"M4 21V10a8 8 0 0 1 16 0v11l-4-3-4 3-4-3zM9 10v2m6-2v2",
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
const visible=()=>!document.hidden&&!el("home").classList.contains("hidden")&&!window.inMatch;
function layout124(root){
  const editor=document.createElement("dialog");
  editor.id="layout124";
  editor.setAttribute("aria-labelledby","editTitle124");
  editor.innerHTML='<form method="dialog"><header><h2 id="editTitle124">Customize home</h2><button aria-label="Close" value="cancel">×</button></header>'+
    '<p>Choose what to show on this device.</p><label>First section<select id="first124"><option value="play">Play online</option><option value="training">Daily training</option><option value="missions">Daily missions</option></select></label>'+
    '<label><input type="checkbox" name="coach"> Personal coach</label>'+
    '<label><input type="checkbox" name="recent"> Recent matches and study shortcuts</label>'+
    '<label><input type="checkbox" name="more"> Extra puzzles and practice</label>'+
    '<footer><button value="reset">Restore defaults</button><button class="primary" value="apply">Apply</button></footer></form>';
  document.body.append(editor);
  const form=editor.firstChild;
  function apply(){
    const prefs=get("home124")||{};
    const first=["missions","training"].includes(prefs.first)?prefs.first:"play";
    root.dataset.first124=el("first124").value=first;
    for(const key of ["coach","recent","more"]){
      form.elements[key].checked=prefs[key]!==false;
      root.classList.toggle("hide-"+key+"124",prefs[key]===false);
    }
    const deck=root.querySelector(".deck78"), missions=el("journey123");
    if(missions){
      if(first==="missions")deck.before(missions);
      else el("homePlan84").before(missions);
    }
    // Keep keyboard traversal in visual order.
    const order=[root.querySelector(".play78"),el("youtubeHome108"),el("archive78"),el("lesson78"),el("review78")];
    const practice=[el("today67"),el("recommend78")];
    deck.append(...(first==="training"?practice.concat(order):order.concat(practice)));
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
  const brief=document.createElement("button");
  brief.type="button";brief.id="sprintBrief124";
  brief.innerHTML='<small>Daily Sprint</small><strong></strong>'+icon("chevron");
  el("youtubeHome108").append(brief);
  brief.onclick=()=>el("youtubeHome108").querySelector("[data-youtube106]").click();
  const trigger=el("live124"),panel=el("pulse124");
  let scores=[],completed="",changes=0;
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
  function results(){
    const leader=scores[0];
    brief.querySelector("small").textContent=leader?"Leading today":"One chance per puzzle";
    brief.querySelector("strong").textContent=leader?leader.handle+" · "+leader.solved+" solved in "+(leader.total/1000).toFixed(3)+"s":"View Sprint results";
    const root=el("highs124");
    root.replaceChildren();
    for(const r of scores.slice(0,3)){
      const line=document.createElement("li"),strong=document.createElement("strong");
      strong.textContent=r.handle;
      line.append(strong,r.solved===3?" solved all three":" solved "+r.solved," in "+(r.total/1000).toFixed(3)+"s");
      root.append(line);
    }
    if(!root.childElementCount)root.textContent="No Sprint times posted yet.";
  }
  trigger.onclick=()=>{
    panel.hidden=!panel.hidden;
    trigger.setAttribute("aria-expanded",String(!panel.hidden));
    if(!panel.hidden){counts();results();}
  };
  el("liveGames124").onclick=()=>window.page("watch");
  el("weekly124").onclick=()=>document.querySelector("#ways115 [data-open115=weekly]").click();
  el("pulseRanks124").onclick=()=>el("youtubeHome108").querySelector("[data-youtube106]").click();
  el("pulsePeople124").onclick=()=>el("activityBell").click();
  window.addEventListener("sprintLeaders124",({detail})=>{
    scores=Array.isArray(detail)?detail.filter(s=>s.handle&&s.solved>0&&Number.isFinite(s.total)):[];
    results();
  });
  window.addEventListener("identityChanged",()=>{completed="";changes=0;scores=[];results();});
  for(const event of ["academyCounts","offline","academyReady"])window.addEventListener(event,counts);
  counts();results();
}
function awards124(){
  const meter=el("xpFill124"),toast=document.createElement("div");
  toast.id="award124";toast.hidden=true;toast.setAttribute("role","status");
  document.body.append(toast);
  let firstRewards=true;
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
  function refresh(){
    const data=window.academyScore?.();
    if(!data||!Number.isFinite(data.xp))return;
    const {xp}=data,level=1+Math.floor(xp/100);
    el("xpLevel124").textContent="Level "+level;
    el("xpTotal124").textContent=xp.toLocaleString()+" XP";
    el("xp124").title=(100-xp%100)+" XP to level "+(level+1);
    meter.style.width=xp%100+"%";
    if(previous!=null&&xp>previous){
      const up=Math.floor(xp/100)>Math.floor(previous/100);
      celebrate("+"+(xp-previous)+" XP"+(up?" · Level "+level:""));
      if(up)window.buzz85?.();
    }
    previous=xp;
  }
  window.addEventListener("earned124",({detail})=>{
    if(!Array.isArray(detail?.items))return;
    const list=detail.items.filter(item=>item.unlocked);
    const newItems=list.filter(item=>!rewards.has(item.id));
    const initialized=get("earned124",null)!==null;
    rewards=new Set(list.map(item=>item.id));save("earned124",[...rewards]);
    if(initialized&&newItems.length){
      const extra=newItems.length-1;
      celebrate("Unlocked · "+newItems[0].name+(extra?" +"+extra:""));
      window.buzz85?.();
    }
    // Login bonuses include past days. Don't present the whole balance as a new gain.
    if(firstRewards&&detail.bonus)previous=undefined;
    firstRewards=false;
  });
  window.addEventListener("sprintRecord124",()=>window.buzz85?.());
  window.addEventListener("rushRecord124",({detail})=>{celebrate("New Rush best · "+detail+" solved");window.buzz85?.();});
  window.addEventListener("identityChanged",()=>{previous=undefined;toast.hidden=true;ready=false;});
  window.addEventListener("academyReady",()=>{refresh();ready=true;});
  window.addEventListener("refreshScore115",refresh);
  window.addEventListener("score124",refresh);
  refresh();
}
export function mountRoyal124(rpc){
  const root=el("dashboard62"),top=root.querySelector(".top78"),ways=el("ways115");
  const gate=document.createElement("div");
  gate.id="gate124";
  top.before(gate);gate.append(top,ways);
  el("streak78").insertAdjacentHTML("beforebegin",'<button id="xp124" data-go="progress"><span><b id="xpLevel124"></b><span id="xpTotal124"></span></span><i><i id="xpFill124"></i></i></button>');
  top.insertAdjacentHTML("beforeend",'<button id="adjust124" title="Customize home" aria-label="Customize home">'+icon("adjust")+'</button>');
  ways.insertAdjacentHTML("beforeend",'<button type="button" id="ghost124">'+icon("ghost")+'Ghost race</button><button type="button" aria-controls="pulse124" aria-expanded="false" id="live124"><span id="presence124"></span>'+icon("chevron")+'</button>');
  gate.insertAdjacentHTML("beforeend",'<section id="pulse124" hidden aria-label="Live community activity"><div><h2>Community</h2><p id="games124"></p><button id="liveGames124">Watch games</button><button id="pulsePeople124">Player alerts</button></div><div><h2>Today’s Sprint leaders</h2><ol id="highs124"></ol><button id="pulseRanks124">Standings</button><button id="weekly124">Cup standings</button></div><small id="pulseStatus124"></small></section>');
  el("ghost124").onclick=()=>raceGhost124(rpc);
  const extra=document.createElement("button");
  extra.id="labGhost124";extra.type="button";extra.textContent="Ghost race";
  extra.onclick=el("ghost124").onclick;
  el("raceLaunch99").after(extra);
  function greeting(){
    const h=new Date().getHours();
    root.querySelector(".greeting94 .only94").textContent=h<12?"Good morning, ":h<18?"Good afternoon, ":"Good evening, ";
  }
  greeting();layout124(root);activity124();awards124();
  window.addEventListener("visit",({detail})=>{
    if(detail==="home")greeting();
    if(window.academyEco||window.inMatch||detail==="online"||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    requestAnimationFrame(()=>{
      const section=el(detail);
      if(section?.matches("main>section:not(.hidden)"))section.animate?.([{opacity:.7},{opacity:1}],{duration:145,easing:"ease-out"});
    });
  });
  document.addEventListener("visibilitychange",()=>{if(visible())greeting()});
}
