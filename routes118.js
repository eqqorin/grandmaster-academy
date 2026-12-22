import { signedIn } from "./account.js?v=123";
import { messages112 } from "./messages112.js?v=125";

const el=id=>document.getElementById(id);
const uuid=value=>typeof value==="string" && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value);
const owner=()=>window.academyLocalProfile;
let ready=false;
const active=()=>ready && signedIn() && uuid(owner());
const worker=navigator.serviceWorker;
const params=new URLSearchParams(location.search);
const cold=!location.hash && params.size===1 && /^alert-/.test(params.get("go"))
  ? params.get("go").slice(6) : "";
let stopWaiting=()=>{};

// Do not redirect a player away from a live board, or follow a stale
// asynchronous dashboard response after they have changed tabs.
function waitFor(node,check){
  const observer=new MutationObserver(check);
  const timer=setTimeout(()=>stopWaiting(),10000);
  stopWaiting=()=>{clearTimeout(timer);observer.disconnect();stopWaiting=()=>{};};
  observer.observe(node,{attributes:true,attributeFilter:["hidden"],childList:true,subtree:true});
}
function admin(kind){
  window.page("account");
  const panel=el("adminPanel");
  const check=()=>{
    if(panel.hidden || !active() || el("account").classList.contains("hidden"))return;
    stopWaiting();
    panel.open=true;
    const tab=kind==="ticket"?"inbox":kind==="registration"?"overview":"beta";
    el(tab+"Tab116").click();
    panel.scrollIntoView({block:"start"});
    if(kind==="test"||kind==="registration"){
      document.querySelector(kind==="test"?'[data-open115="beta"]':'[data-open115="analytics"]').click();
    }
  };
  waitFor(panel,check);
  check();
}
function online(kind,ref){
  // Reset an already open Daily board before requesting a different one.
  if(!el("online").classList.contains("hidden") && !el("match").hidden)window.page("home");
  if(kind==="challenge" && uuid(ref)){
    // Prepare an invitation. Only the player's explicit Join can start it.
    el("join79").open=true;
    el("roomCode").value=ref;
    el("invitationForm").classList.add("incoming");
  }
  window.page("online");
  if(!uuid(ref))return;
  // Wait for the lobby response. It may restore a live game, which takes
  // precedence over opening a correspondence game or an old invitation.
  waitFor(el("online"),()=>{
    if(!active() || window.inMatch || !el("match").hidden)return stopWaiting();
    if(el("lobby").hidden)return;
    if(kind==="challenge"){
      stopWaiting();
      el("join79").scrollIntoView({block:"center"});
    }else if(el("netState").classList.contains("ready79")){
      stopWaiting();
      window.lobby85.read(ref);
    }
  });
}
function announcement(title,body){
  window.page("home");
  el("announcement118")?.remove();
  const card=document.createElement("article");
  card.id="announcement118";
  card.className="block78";
  card.style.overflowWrap="anywhere";
  card.style.marginBottom="12px";
  const heading=document.createElement("div"), name=document.createElement("h2");
  const close=document.createElement("button"), message=document.createElement("p");
  heading.className="heading78";
  name.textContent=title;
  message.textContent=body;
  close.type="button";
  close.textContent="Dismiss";
  close.onclick=()=>card.remove();
  heading.append(name,close);
  card.append(heading,message);
  el("notices117").before(card);
  close.focus({preventScroll:true});
}
function route({kind,ref,title,body}){
  stopWaiting();
  if(window.inMatch)return;
  switch(kind){
    case "search": return el("activityBell").click();
    case "challenge":
      if(typeof ref==="string" && ref.startsWith("custom:") && uuid(ref.slice(7))){
        window.dispatchEvent(new CustomEvent("custom119",{detail:ref.slice(7)}));return;
      }
      return online(kind,ref);
    case "match": case "turn": return online(kind,ref);
    case "dm": return messages112(ref);
    case "friend": return window.page("circle");
    case "support":
      window.page("support");
      return el("myTickets").parentElement.scrollIntoView({block:"start"});
    case "founder": case "report":
      window.dispatchEvent(new CustomEvent("club117",{detail:kind==="founder"?"session":"training"}));
      if(kind==="report"){
        const report=document.querySelector("#club117[open] .weeklyTraining117");
        if(report){
          report.parentElement.prepend(report);
          // The Monday notice is generated for the last completed UTC week.
          report.querySelector(".period117 button:last-child")?.click();
        }
      }
      return;
    case "youtube": return window.page("lab"); // Previously delivered puzzle alerts.
    case "chest": case "streak": return document.querySelector('[data-open115="rewards"]').click();
    case "overtaken": return document.querySelector('[data-open115="weekly"]').click();
    case "registration": case "application": case "test": case "ticket": return admin(kind);
    case "announcement": return announcement(title,body);
  }
}

async function send(type,id){
  if(!worker || !active())return;
  const profile=owner();
  try{
    const sw=worker.controller||(await worker.ready).active;
    if(active() && owner()===profile)sw?.postMessage({type,id,owner:profile});
  }catch{/* No service worker available. Ordinary in-app links still work. */}
}
function seen(){
  if(!document.hidden)send("seen118");
}
worker?.addEventListener?.("message",e=>{
  if(!e.source || (worker.controller && e.source!==worker.controller))return;
  const m=e.data;
  if(m?.type==="profile118")return e.ports[0]?.postMessage(active()?owner():null);
  if(!active() || !uuid(m?.id))return;
  if(m.type==="open118")send("claim118",m.id);
  if(m.type==="route118" && m.owner===owner() && Number.isSafeInteger(m.expires) && m.expires>Date.now())route(m);
});
window.addEventListener("academyReady",()=>{
  ready=true;
  seen();
  if(active() && uuid(cold)){
    history.replaceState(null,"",location.pathname);
    send("claim118",cold);
  }
},{once:true});
window.addEventListener("identityChanged",()=>{ready=false;stopWaiting();el("announcement118")?.remove();});
for(const name of ["visit","liveStart","pagehide"])window.addEventListener(name,()=>stopWaiting());
window.addEventListener("focus",seen);
document.addEventListener("visibilitychange",seen);
