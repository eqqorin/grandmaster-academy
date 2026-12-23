import { rpc, flag } from "./gallery.js?v=123";
import { signedIn } from "./account.js?v=220";
import { request } from "./online.js?v=125";
import { challenge112 } from "./challenge112.js?v=123";

const boardKey = value => typeof value==="string" && /^[a-f0-9]{64}$/.test(value);
const same = (p,handle) => typeof p?.handle==="string" && p.handle.toLowerCase()===handle.toLowerCase();
function add(root,tag,cls,text=""){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  el.textContent=text;
  root.append(el);
  return el;
}
function button(root,text,action,cls=""){
  const b=add(root,"button",cls,text);
  b.type="button";
  b.onclick=action;
  return b;
}

// Feed rows contain only the card revision. Fetch the picture when a row
// enters view, with a shared request and a bounded, per-session memory cache.
const pictures=new Map();
const pendingFaces=new WeakMap();
let observer,epoch=0;
for(const event of ["identityChanged","pagehide"])window.addEventListener(event,()=>{
  epoch++;
  observer?.disconnect();
  pictures.clear();
});
function visibleFace(node){
  const state=pendingFaces.get(node);
  pendingFaces.delete(node);
  if(!state||state.epoch!==epoch||!node.isConnected||!signedIn())return;
  const {handle,revision}=state;
  const key=handle.toLowerCase()+"#"+revision;
  let pending=pictures.get(key);
  if(!pending){
    pending=rpc("academy_chat113",{op:"person",payload:{handle}}).then(data=>{
      if(!same(data,handle))throw Error();
      return data.avatar;
    }).catch(()=>{
      if(pictures.get(key)===pending)pictures.delete(key);
      return null;
    });
    pictures.set(key,pending);
    if(pictures.size>120)pictures.delete(pictures.keys().next().value);
  }
  pending.then(value=>{if(state.epoch===epoch && node.isConnected)photo(node,value);});
}
function photo(node,avatar){
  if(typeof avatar!=="string" || avatar.length>32768 || !/^\/9j\/[a-zA-Z0-9+/]*={0,2}$/.test(avatar))return;
  const img=new Image(),initial=node.textContent;
  img.alt="";
  img.decoding="async";
  img.onerror=()=>{node.textContent=initial;};
  img.src="data:image/jpeg;base64,"+avatar;
  node.replaceChildren(img);
}
// Only display the JPEG payload accepted by the public Academy card editor.
export function avatar113(handle,avatar){
  const node=document.createElement("span");
  node.className="face113";
  node.setAttribute("aria-hidden","true");
  node.textContent=String(handle||"?").slice(0,1).toUpperCase();
  if(Number.isSafeInteger(avatar)&&avatar>=0&&typeof handle==="string"){
    pendingFaces.set(node,{handle,revision:avatar,epoch});
    if(typeof IntersectionObserver==="function"){
      observer??=new IntersectionObserver(entries=>{
        for(const e of entries){
          if(!e.target.isConnected||e.isIntersecting){
            observer.unobserve(e.target);
            if(e.isIntersecting)visibleFace(e.target);
          }
        }
      });
      observer.observe(node);
    }else queueMicrotask(()=>visibleFace(node));
  }else photo(node,avatar);
  return node;
}

// The gallery verifies current eligibility via academy_watch. A private game
// ID is not a spectator key, even when the two members are friends.
export function spectate113(key){
  if(!boardKey(key)||window.inMatch||!signedIn())return false;
  window.spectatorKey113=key;
  window.page("watch");
  return true;
}

function trophies(root,p){
  const badges=[];
  if(p.wins>=1)badges.push("First victory");
  if(p.mates>=5)badges.push("Royal hunt");
  if(p.longGames>=10)badges.push("Endurance");
  if(p.games>=100)badges.push("Century");
  const best=(Array.isArray(p.medals)?p.medals:[]).filter(m=>m.place>0).sort((a,b)=>a.place-b.place)[0];
  if(best)badges.unshift("Season best · #"+best.place);
  root.replaceChildren();
  for(const badge of badges)add(root,"span","award113",badge);
  if(!badges.length)add(root,"small","","No rated achievements yet.");
}

export function profile113(handle){
  if(typeof handle!=="string"||!/^[a-zA-Z][a-zA-Z0-9_]{2,19}$/.test(handle)||
    !signedIn()||window.inMatch||(globalThis.academyViews ?? document).getElementById("player113"))return;
  const dialog=add(document.body,"dialog");
  dialog.id="player113";
  dialog.setAttribute("aria-labelledby","playerTitle113");
  const listeners=new AbortController();
  let serial=0;
  function close(){
    listeners.abort();
    if(dialog.open)dialog.close();
    dialog.remove();
  }
  for(const name of ["visit","identityChanged","liveStart","pagehide","friendBlocked112"])
    window.addEventListener(name,close,{signal:listeners.signal});
  dialog.onclose=close;
  dialog.onclick=e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
  };
  const head=add(dialog,"div","personHead113");
  const face=add(head,"span","portrait113");
  face.append(avatar113(handle));
  const identity=add(head,"div","identity113");
  add(identity,"h2","",handle).id="playerTitle113";
  const meta=add(identity,"div","meta113");
  const cancel=button(head,"×",close,"close113");
  cancel.setAttribute("aria-label","Close profile");
  cancel.autofocus=true;
  const content=add(dialog,"div","personBody113");
  dialog.showModal();

  async function load(){
    const ticket=++serial;
    const active=()=>ticket===serial&&dialog.open&&signedIn()&&!window.inMatch;
    content.replaceChildren();
    const status=add(content,"p","","Loading player…");
    status.setAttribute("role","status");
    let person;
    try {
      person=await rpc("academy_chat113",{op:"person",payload:{handle}});
      if(!active())return;
      if(!same(person,handle)){
        status.textContent=person?.error==="slow"?"Please wait a moment and try again.":"Player unavailable.";
        return;
      }
    }catch{
      if(!active())return;
      status.textContent="Couldn’t open this profile.";
      button(content,"Try again",load);
      return;
    }
    face.replaceChildren(avatar113(handle,person.avatar));
    window.dispatchEvent(new CustomEvent("look115",{detail:{handle,face:face.firstElementChild,area:meta}}));
    if(person.founder)add(meta,"span","founder113","Founder");
    const state={online:"Online",away:"Away",playing:"In game"}[person.status];
    if(state)add(meta,"span","presence113 "+person.status,state);
    else if(person.friend)add(meta,"span","","Friend");
    content.replaceChildren();
    const facts=add(content,"div","facts113");
    const rating=add(facts,"strong","rating113",Number.isFinite(person.rating)?person.rating+" Elo":"Elo unavailable");
    const place=add(facts,"span","place113");
    function region(code){
      const icon=flag(code);
      if(!icon)return;
      const text=icon.getAttribute("aria-label")||code;
      icon.setAttribute("aria-hidden","true");
      place.replaceChildren(icon," "+text);
    }
    region(person.region);
    add(content,"h3","","Rated achievements");
    const earned=add(content,"div","awards113");
    add(earned,"small","","Checking achievements…");
    const actions=add(content,"div","personActions113");
    const self=person.mine||(globalThis.academyViews ?? document).getElementById("user78")?.textContent.trim()===person.handle;
    const watchable=person.status==="playing"&&boardKey(person.game);
    if(watchable)button(actions,"Spectate",()=>{close();spectate113(person.game);},"primary113");
    if(!self){
      const challenge=button(actions,"Challenge",()=>challenge112(person.handle),watchable?"":"primary113");
      challenge.id="playerChallenge113";
    }
    button(actions,"Full profile",()=>{close();window.openAcademyPlayer(person.handle);});
    if(!self){
      const mute=button(actions,person.muted?"Unmute":"Mute",async()=>{
        mute.disabled=true;
        note.textContent="";
        try{
          const saved=await rpc("academy_chat113",{op:"mute",payload:{handle:person.handle,muted:!person.muted}});
          if(!active())return;
          if(typeof saved?.muted!=="boolean")throw Error();
          person.muted=saved.muted;
          mute.textContent=person.muted?"Unmute":"Mute";
          note.textContent=person.muted?"Player muted.":"Player unmuted.";
          window.dispatchEvent(new Event("muted113"));
        }catch{
          if(active())note.textContent="Couldn’t change this setting. Try again.";
        }finally{mute.disabled=false;}
      });
      mute.id="playerMute113";
    }
    const note=add(content,"p","playerNote113");
    note.setAttribute("role","status");
    if(!Number.isFinite(person.rating)||!Object.hasOwn(person,"region")){
      rpc("academy_players",{search_name:"",exact_name:handle,page_no:0,game_mode:"all"}).then(p=>{
        if(!active()||!same(p,handle))return;
        if(Number.isFinite(p.rating))rating.textContent=p.rating+" Elo";
        region(p.region);
      }).catch(()=>{});
    }
    try {
      const p=(await request("realm",{handle})).career;
      if(!active())return;
      if(!same(p,handle))throw Error();
      if(Number.isFinite(p.rating)&&!Number.isFinite(person.rating))rating.textContent=p.rating+" Elo";
      if(p.mine)for(const el of actions.querySelectorAll("#playerChallenge113,#playerMute113"))el.remove();
      trophies(earned,p);
    }catch{
      if(active())earned.textContent="Achievements unavailable.";
    }
  }
  load();
}
