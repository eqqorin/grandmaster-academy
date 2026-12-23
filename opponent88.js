import {rpc,flag} from "./gallery.js?v=123";

function node(tag,cls="",text=""){
  const el=document.createElement(tag);
  el.className=cls;el.textContent=text;
  return el;
}
export function outcomeChart(p){
  const root=node("div","chart88");
  const counts=[["Wins",p.wins,"win"],["Draws",p.draws,"draw"],["Losses",p.losses,"loss"]];
  const total=counts.reduce((n,[,value])=>n+value,0);
  if(!Number.isSafeInteger(total)||total!==p.games||counts.some(([,n])=>!Number.isSafeInteger(n)||n<0)){
    root.textContent="Record unavailable.";return root;
  }
  if(total===0){root.textContent="No completed games in this category yet.";return root;}
  const ring=node("div","donut88");
  ring.style.setProperty("--won",100*p.wins/total+"%");
  ring.style.setProperty("--held",100*(p.wins+p.draws)/total+"%");
  const center=node("div");
  center.append(node("strong","",total.toLocaleString()),node("small","",total===1?"Game":"Games"));
  ring.append(center);
  const list=node("div","legend88");
  for(const [label,count,cls] of counts){
    const row=node("div",cls+"88");
    row.append(node("span","",label),node("strong","",count.toLocaleString()),node("small","",(100*count/total).toFixed(1)+"%"));
    list.append(row);
  }
  root.append(ring,list);
  return root;
}

const dialog=node("dialog");
dialog.id="opponent88";dialog.setAttribute("aria-labelledby","playerName88");
const head=node("div","line88"),name=node("h2"),close=node("button","","✕");
name.id="playerName88";
close.type="button";close.autofocus=true;close.setAttribute("aria-label","Close player statistics");
head.append(name,close);
const clock=node("small","time88"),filters=node("div","filters88"),body=node("div","recordBody88");
body.setAttribute("aria-live","polite");
dialog.append(head,clock,filters,body);
document.body.append(dialog);
let ticket=0,observer;
function dismiss(){
  ticket++;
  observer?.disconnect();
  if(dialog.open)dialog.close();
}
close.onclick=dismiss;
dialog.oncancel=dismiss;
dialog.onclick=e=>{if(e.target===dialog)dismiss();};
for(const event of ["visit","result84","identityChanged","pagehide"])window.addEventListener(event,dismiss);
function show(handle){
  if(!handle||dialog.open)return;
  name.textContent=handle;
  filters.replaceChildren();
  async function load(mode){
    const request=++ticket;
    body.textContent="Loading record…";
    for(const item of filters.children)item.setAttribute("aria-pressed",String(item.dataset.mode===mode));
    try{
      const p=await rpc("academy_players",{search_name:"",exact_name:handle,page_no:0,game_mode:mode});
      if(!dialog.open||request!==ticket)return;
      if(p?.missing){body.textContent="This player is no longer available.";return;}
      if(!p?.handle||!Number.isFinite(p.rating)||p.handle.toLowerCase()!==handle.toLowerCase())throw Error();
      name.replaceChildren(flag(p.region),p.handle);
      const info=node("p","meta88",p.rating+" Elo"+(p.joined?" · Joined "+p.joined:""));
      body.replaceChildren(info,node("small","","Completed public matches"),outcomeChart(p));
      const recent=p.recent?.slice(0,10).reverse();
      if(recent?.length){
        const strip=node("div","form88");
        for(const g of recent){
          const key={W:"win",D:"draw",L:"loss"}[g.outcome];
          if(key)strip.append(node("b",key+"88",g.outcome));
        }
        if(strip.childElementCount)body.append(node("small","","Recent results · Newest on the right"),strip);
      }
    }catch{
      if(request!==ticket||!dialog.open)return;
      const retry=node("button","","Retry");
      retry.onclick=()=>load(mode);
      body.replaceChildren(node("p","","Couldn’t load this record."),retry);
    }
  }
  for(const [mode,label] of [["all","All games"],["rated","Rated"],["casual","Casual"]]){
    const b=node("button","",label);b.type="button";b.dataset.mode=mode;
    b.onclick=()=>{if(b.getAttribute("aria-pressed")!=="true")load(mode);};filters.append(b);
  }
  clock.hidden=!window.inMatch;
  if(window.inMatch){
    const mine=(globalThis.academyViews ?? document).getElementById("myTime");
    const sync=()=>{clock.textContent="Game in progress · Your clock "+mine.textContent;};
    observer=new MutationObserver(sync);observer.observe(mine,{subtree:true,childList:true,characterData:true});
    sync();
  }
  dialog.showModal();
  load("all");
}
document.addEventListener("click",event=>{
  const button=event.target.closest("button[data-opponent88]");
  if(button)show(button.dataset.opponent88);
});
