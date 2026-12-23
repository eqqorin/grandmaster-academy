import {dialog, show as showDialog} from "./dialogs216.js";
import { renderShowcase123 } from "./showcase123.js?v=124";
import { styleTitle123 } from "./titles123.js?v=123";
import { rpc } from "./gallery.js?v=123";
import { signedIn } from "./account.js?v=123";
import { initReferral115, mountReferral115 } from "./referral115.js?v=123";
import { initAnalytics115, mountAnalytics115 } from "./analytics115.js?v=125";

import { mountRewards115 } from "./rewards115.js?v=128";
async function mountBeta115(root) {
  const beta = await import("./beta115.js?v=123");
  if (root.isConnected && signedIn() && !el("adminPanel").hidden && admin.open)
    return beta.mountBeta115(root);
}

const el=id=>document.getElementById(id);
const player=dialog("growth115", "growthHeading115"), admin=dialog("admin115", "adminHeading115"), socials=dialog("socials138", "socialsTitle138");
const dialogs=[player,admin,socials];
const headings={rewards:"Academy titles",referrals:"Invite friends",
  beta:"Beta dashboard",analytics:"Player analytics"};
const playerTabs={rewards:"Titles",referrals:"Invites"};
const adminTabs={beta:"Beta testing",analytics:"Analytics"};
const titles={"trial5":"Fork Scout","trial15":"Pin Collector","trial25":"Skewer Smith","trial50":"Tempo Thief","trial75":"Keeper of the Initiative","trial100":"The Hundredfold Crown","mate1":"First Coronation","mate5":"Escape Artist’s Bane","mate15":"Back Rank Warden","mate25":"Builder of Mating Nets","mate50":"The King’s Last Witness","mate100":"Crownfall Centurion","oops1":"The Accidental Gambit","oops5":"Piece Donation Society","oops15":"Knight Shift Mishap","oops25":"Minister of Loose Pieces","oops50":"Patron of Lost Causes","oops100":"Grandmaster of Second Chances"};
const pacific=new Intl.DateTimeFormat("en-US",{timeZone:"America/Los_Angeles",dateStyle:"short"});
const session=()=>window.academyLocalProfile;
let ready=false, version=0, checked="", current, flight, retryAt=0;
function add(parent,tag,cls,text){
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(text!=null)node.textContent=text;
  if(tag==="button")node.type="button";
  parent.append(node);
  return node;
}
function titleIn(area,data){
  if(!area)return;
  const group=area.tagName==="H2"?area.parentElement:area;
  for(const badge of group.querySelectorAll(":scope > .early86,:scope > .title82"))styleTitle123(badge,data?.style);
  let badge=area.querySelector(".wear115");
  const title=titles[data?.title];
  if(!title){badge?.remove();return;}
  badge??=add(area,"span","wear115");
  badge.textContent=title;
  styleTitle123(badge,data.style);
}
function apply(data){
  current=data;

  for(const face of document.querySelectorAll("#me78 .avatar78,#avatar79,#portrait82")){
    if(data?.frame)face.dataset.frame115=data.frame;
    else delete face.dataset.frame115;
  }
  for(const key of ["myTitle86","lobbyTitle86"])titleIn(el(key)?.parentElement,data);
  if(data)window.dispatchEvent(new CustomEvent("earned124",{detail:data}));

}
window.addEventListener("rewardsChanged115",({detail})=>{
  if(current&&signedIn()&&detail?.handle===current.handle){version++;flight=null;apply(detail);}
});
window.addEventListener("look115",async({detail:{handle,area,face}})=>{
  if(!signedIn()||!handle||!area?.isConnected)return;
  const owner=session();
  try{
    const look=handle===current?.handle?current:await rpc("academy_rewards115",{op:"show",payload:{handle}});
    if(owner!==session()||!area.isConnected||look?.handle!==handle)return;
    titleIn(area,look);
    renderShowcase123(area,look);
    if(!look.frame)return;
    if(!face && area.tagName==="H2"){
      face=add(area,"span","initial115",handle[0].toUpperCase());
      face.setAttribute("aria-hidden","true");area.prepend(face);
    }
    if(face)face.dataset.frame115=look.frame;
  }catch{/* A profile stays usable while the cosmetics service is offline. */}
});

function checkin(force=false){
  if(!ready||!signedIn()||window.inMatch||document.hidden)return;
  if(flight)return flight;
  const day=pacific.format(Date.now());
  if(!force && (checked===day||retryAt>Date.now()))return current;
  const request=++version,owner=session();
  retryAt=Date.now()+60000;
  flight=rpc("academy_rewards115",{op:"checkin",payload:{}}).then(data=>{
    if(request!==version||owner!==session()||!signedIn())return;
    if(!Array.isArray(data?.items)||!data.handle)return;
    checked=day;
    apply(data);
    return data;
  }).catch(()=>null).finally(()=>{if(request===version)flight=null;});
  return flight;
}
async function rewards(root){
  root.textContent="Loading rewards…";
  const data=await checkin(true);
  if(!root.isConnected)return;
  if(data)return mountRewards115(root,data);
  root.textContent="Couldn’t load rewards. Your training is still available. ";
  add(root,"button","","Try again").onclick=()=>rewards(root);
}
const renderers={rewards,referrals:mountReferral115,beta:mountBeta115,analytics:mountAnalytics115};
function dialogHeading(dlg,closeLabel){
  const top=add(dlg,"div","heading115");
  const line=add(top,"div","titleLine115");
  const heading=add(line,"h2");
  heading.id=dlg.getAttribute("aria-labelledby");
  const close=add(line,"button","close115","×");
  close.setAttribute("aria-label",closeLabel);
  close.onclick=()=>dlg.close();
  return top;
}
el("openSocials138").onclick=()=>{
  if(!ready||!signedIn()||window.inMatch||socials.open)return;
  // Share the signed-in footer's destinations, icons and accessible link labels.
  socials.replaceChildren();
  dialogHeading(socials,"Close socials").querySelector("h2").textContent="Socials";
  socials.append(document.querySelector("footer .social136").cloneNode(true));
  showDialog(socials);
  socials.scrollTop=0;
};
function open(tab,studio=false){
  const manager=Object.hasOwn(adminTabs,tab);
  if(!ready||!signedIn()||window.inMatch||!Object.hasOwn(renderers,tab)||(manager&&el("adminPanel").hidden))return;
  const dlg=manager?admin:player;
  let top=dlg.querySelector(".heading115");
  if(!top){
    top=dialogHeading(dlg,manager?"Close admin dashboard":"Close titles");
    const tabs=add(top,"div","tabs115");
    tabs.setAttribute("role","group");
    tabs.setAttribute("aria-label",manager?"Admin tools":"Player tools");
    for(const [id,label] of Object.entries(manager?adminTabs:playerTabs)){
      const b=add(tabs,"button","",label);
      b.dataset.tab=id;
      b.onclick=()=>{if(b.getAttribute("aria-pressed")!=="true")open(id);};
    }
  }
  top.querySelector("h2").textContent=headings[tab];
  for(const b of top.querySelectorAll("[data-tab]"))b.setAttribute("aria-pressed",String(b.dataset.tab===tab));
  dlg.querySelector(".content115")?.remove();
  const root=add(dlg,"div","content115");
  if(!dlg.open)showDialog(dlg);
  dlg.scrollTop=0;
  Promise.resolve().then(()=>renderers[tab](root)).then(()=>{
    const editor=studio&&root.querySelector("#titleStudio123");
    if(editor&&editor.isConnected&&dlg.open){
      editor.open=true;
      editor.querySelector("summary").focus({preventScroll:true});
      editor.scrollIntoView({block:"start"});
    }
  }).catch(()=>{
    if(!root.isConnected)return;
    root.textContent="Couldn’t load this page. ";
    add(root,"button","","Retry").onclick=()=>open(tab);
  });
  if(!manager)window.dispatchEvent(new CustomEvent("growth115",{detail:tab}));
}
for(const dlg of dialogs){
  dlg.addEventListener("close",()=>{if(!dlg.open)dlg.replaceChildren();});
  dlg.addEventListener("click",e=>{
    if(e.target!==dlg)return;
    const r=dlg.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close();
  });
}
function closeDialogs(){
  for(const dlg of dialogs){if(dlg.open)dlg.close();dlg.replaceChildren();}
}
window.addEventListener("betaReview115",()=>{
  if(!admin.open||el("adminPanel").hidden)return;
  admin.close();
  const applications=el("betaAdmin100");
  if(applications){
    applications.tabIndex=-1;
    applications.focus({preventScroll:true});
    applications.scrollIntoView({block:"start"});
  }
});
el("adminPanel").querySelector("summary").after(el("adminButtons115"));
new MutationObserver(()=>{if(el("adminPanel").hidden&&admin.open)admin.close();})
  .observe(el("adminPanel"),{attributes:true,attributeFilter:["hidden"]});
el("styleProfile123").onclick=()=>open("rewards",true);
for(const b of document.querySelectorAll("[data-open115]"))b.onclick=()=>open(b.dataset.open115);
function entries(active){
  el("ways115").hidden=!active;
  for(const b of document.querySelectorAll(".link115"))b.hidden=!active;
}
window.addEventListener("academyReady",()=>{
  ready=true;
  entries(signedIn());
  checkin();
},{once:true});
window.addEventListener("identityChanged",()=>{
  ready=false;version++;checked="";flight=null;retryAt=0;
  closeDialogs();entries(false);apply(null);
});
for(const name of ["visit","liveStart","pagehide"])window.addEventListener(name,closeDialogs);
const refresh=()=>{if(!document.hidden)checkin();};
document.addEventListener("visibilitychange",refresh);
window.addEventListener("online",()=>{retryAt=0;refresh();});
window.addEventListener("focus",refresh);
window.addEventListener("visit",refresh);
// An already open app should count the next day's first interaction, not idle time.
let lastAction=0;
const active=()=>{if(Date.now()-lastAction>10000){lastAction=Date.now();refresh();}};
document.addEventListener("pointerdown",active,{passive:true});
document.addEventListener("keydown",active);
initReferral115();
initAnalytics115();

for(const event of ["matchFinished125","trialMilestone204"])window.addEventListener(event,()=>{checked="";retryAt=0;setTimeout(()=>checkin(true),400);});
window.addEventListener("reviewMilestone204",async({detail})=>{
  if(!ready||!signedIn()||window.inMatch)return;
  try{
    const result=await rpc("academy_rewards115",{op:"review204",payload:detail});
    if(result?.recorded)await checkin(true);
  }catch{}
});

// Only celebrate earned account titles. Wait for live games, timers and modal dialogs to clear.
const queue204=[];
let reveal204, timer204;
const seen204=()=>"gma-title-reveals204:"+session();
function seenIds204(){
  try{return new Set(JSON.parse(localStorage.getItem(seen204())||"[]"));}catch{return new Set();}
}
function show204(){
 clearTimeout(timer204);
 if(!queue204.length||reveal204?.open)return;
 if(!ready||document.hidden||window.inMatch||document.querySelector('dialog[open],#rush.running88,#lab:not(.hidden),#online:not(.hidden) #match:not([hidden]) #gameStatus:empty')){
   timer204=setTimeout(show204,1500);return;
 }
 const item=queue204.shift(),owner=session();
 const dlg=document.createElement("dialog");reveal204=dlg;dlg.id="unlock204";
 dlg.setAttribute("aria-labelledby","newTitle204");
 const rays=add(dlg,"div","rays204");rays.setAttribute("aria-hidden","true");
 for(let i=0;i<24;i++){
   const spark=add(rays,"i");spark.style.setProperty("--turn",15*i+"deg");spark.style.setProperty("--delay",i%5*65+"ms");
 }
 const seal=add(dlg,"div","seal204","♛");seal.setAttribute("aria-hidden","true");
 add(dlg,"small","","NEW TITLE UNLOCKED");
 add(dlg,"h2","",item.name).id="newTitle204";
 add(dlg,"p","",item.group==="trial"?item.goal+" puzzles solved in one ranked Tactics Trial":
    item.group==="mate"?item.goal+" online "+(item.goal===1?"checkmate":"checkmates"):
    item.goal+" "+(item.goal===1?"blunder":"blunders")+" in reviewed online games");
 const status=add(dlg,"div");status.setAttribute("role","status");
 const wear=add(dlg,"button","primary","Equip title"),later=add(dlg,"button","","Maybe later");
 later.onclick=()=>dlg.close();
 wear.onclick=async()=>{
   if(session()!==owner||window.inMatch)return;
   wear.disabled=true;
   try{
     const result=await rpc("academy_rewards115",{op:"equip",payload:{kind:"title",id:item.id}});
     if(owner!==session())return;
     if(result?.title!==item.id)throw Error();
     apply(result);dlg.close();
   }catch{wear.disabled=false;status.textContent="Couldn’t equip this title. Try again from Titles.";}
 };
 dlg.onclose=()=>{dlg.remove();timer204=setTimeout(show204,300);};
 document.body.append(dlg);showDialog(dlg);
 const seen=seenIds204();seen.add(item.id);
 try{localStorage.setItem(seen204(),JSON.stringify([...seen]));}catch{}
 window.buzz85?.();
}
const queued204=new Set();
window.addEventListener("earned124",({detail})=>{
 const seen=seenIds204();
 for(const item of detail.items||[])if(item.kind==="title"&&item.unlocked&&titles[item.id]&&!seen.has(item.id)&&!queued204.has(item.id)){
   queued204.add(item.id);queue204.push(item);
 }
 if(queue204.length){clearTimeout(timer204);timer204=setTimeout(show204,650);}
});
window.addEventListener("liveStart",()=>reveal204?.close());
window.addEventListener("identityChanged",()=>{queue204.length=0;queued204.clear();reveal204?.close();});
