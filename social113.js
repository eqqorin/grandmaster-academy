// A top-layer picker also works inside the scrolling lobby or a private thread.
const choices=["👍","❤️","😂","🔥","♟️"];
function control(parent,label,text,click){
  const b=document.createElement("button");
  b.type="button";
  b.setAttribute("aria-label",label);
  b.title=label;
  b.textContent=text;
  b.onclick=click;
  parent.append(b);
  return b;
}
let picker;
const close=()=>picker?.close();
for(const type of ["visit","identityChanged","pagehide","liveStart"])window.addEventListener(type,close);
export function reactions113(item,callback){
  const wrap=document.createElement("div");
  wrap.className="reactions113";
  const list=Array.isArray(item.reactions)?item.reactions:[];
  function pick(){
    if(!picker){
      picker=document.createElement("dialog");
      picker.id="react113";
      picker.setAttribute("aria-label","Choose a reaction");
      document.body.append(picker);
      picker.onclick=e=>{if(e.target===picker)close();};
      picker.onclose=()=>{if(!picker.open)picker.replaceChildren();};
    }
    picker.replaceChildren();
    const head=document.createElement("div");
    head.textContent="React";
    picker.append(head);
    control(head,"Close reactions","×",close);
    const bar=document.createElement("div");
    picker.append(bar);
    for(const emoji of choices){
      const selected=list.some(r=>r.emoji===emoji && r.mine);
      const b=control(bar,(selected?"Remove ":"React with ")+emoji,emoji,()=>{
        close();if(wrap.isConnected)callback(emoji);
      });
      b.setAttribute("aria-pressed",String(selected));
    }
    picker.showModal();
  }
  for(const row of list){
    if(!choices.includes(row.emoji)||!Number.isInteger(row.n)||row.n<1)continue;
    const b=control(wrap,(row.mine?"Remove ":"React with ")+row.emoji+" · "+row.n,row.emoji+" "+row.n,()=>callback(row.emoji));
    b.setAttribute("aria-pressed",String(row.mine));
  }
  const plus=control(wrap,"Add reaction","",pick);
  plus.className="smile113";
  plus.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20 12a9 9 0 1 1-9-9m6 1h6m-3-3v6M7 14q4 5 8 0M8 9v1m6-1v1"/></svg>';
  return wrap;
}

const soundKey=()=>"gm-chat-sound113:"+window.academyLocalProfile;
export function soundEnabled113(){try{return localStorage.getItem(soundKey())==="yes";}catch{return false;}}
let lastChime=0;
export function notify113(){
  if(!document.hidden && !window.inMatch && soundEnabled113() && Date.now()-lastChime>1800){
    lastChime=Date.now();
    window.academySound?.play("message");
  }
}
export function toggleSound113(enable){
  try{localStorage.setItem(soundKey(),enable?"yes":"no");}catch{}
  window.dispatchEvent(new Event("sound113"));
  if(enable)notify113();
}
window.addEventListener("incomingDM113",notify113);
