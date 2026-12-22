import { rpc } from "./gallery.js?v=99";

const groups = {login:"Sign-in", play:"Play", weekly:"Weekly", referral:"Invites"};
const shapes = {
  crown:"M3 7l5 4 4-8 4 8 5-4-2 10H5L3 7Zm3 13h12",
  flame:"M13 2c1 7-6 7-3 12-3-1-4-3-4-5-6 11 7 17 13 9 4-6-3-12-6-16Zm-1 19c-4-3 1-6 1-8 2 3 4 6-1 8Z",
  arrow:"M4 12h16m-6-6 6 6-6 6",
  check:"M4 12l5 5L20 6",
  lock:"M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3"
};
function icon(key) {
  const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
  const path=document.createElementNS(ns,"path");
  path.setAttribute("d",shapes[key]);
  svg.setAttribute("aria-hidden","true");
  svg.setAttribute("viewBox","0 0 24 24");
  svg.append(path);
  return svg;
}
function add(parent,tag,cls,text) {
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(text!=null)el.textContent=text;
  if(tag==="button")el.type="button";
  parent.append(el);
  return el;
}
const num=n=>Number(n).toLocaleString();
const days=n=>num(n)+(n===1?" day":" days");
function meter(parent,name,value,goal) {
  const bar=add(parent,"progress");
  bar.max=goal;
  bar.value=value;
  bar.setAttribute("aria-label",name);
}
function portrait(parent,handle,frame) {
  const initial=Array.from(handle)[0]?.toUpperCase()||"♞";
  const face=add(parent,"span","monogram115",initial);
  face.setAttribute("aria-hidden","true");
  if(frame)face.dataset.frame115=frame;
}

function training(parent,data) {
  const identity=add(parent,"div","identity115");
  portrait(identity,data.handle,data.frame);
  const info=add(identity,"div","name115");
  add(info,"strong","",data.handle);
  const current=kind=>data.items.find(i=>i.kind===kind && i.id===data[kind])?.name;
  add(info,"div","",current("title")||"No title equipped");
  const frame=current("frame");
  add(info,"div","",frame?frame+" frame":"No frame equipped");

  const {xp,nextUnlock}=window.academyScore?.()||{};
  if(Number.isFinite(xp)){
    const level=Math.floor(xp/100)+1,within=xp%100;
    const stats=add(parent,"div","between115");
    const rank=add(stats,"strong","rank115","Level "+num(level));
    rank.prepend(icon("crown"));
    add(stats,"b","",num(xp)+" XP");
    meter(parent,"Level "+level+" progress",within,100);
    add(parent,"div","",(100-within)+" XP to Level "+num(level+1));
    if(nextUnlock)add(parent,"div","","Level "+nextUnlock[1]+" unlocks "+nextUnlock[0]+" in the Vault.");
  }else add(parent,"div","","Training XP is unavailable.");
  const record=add(parent,"button","record115","Training record");
  record.append(icon("arrow"));
  record.onclick=()=>{
    record.closest("dialog")?.close();
    window.page("progress");
  };
}

function daily(parent,data) {
  const top=add(parent,"div","between115");
  const label=add(top,"strong","rank115","Daily sign-in");
  label.prepend(icon("flame"));
  const today=add(top,"b","earned115","+"+num(data.todayXP)+" XP today");
  today.prepend(icon("check"));
  const stats=add(parent,"div","between115");
  add(stats,"b","",num(data.streak)+"-day streak");
  add(stats,"span","","Best · "+days(data.best));
  const count=data.streak?(data.streak-1)%7+1:0;
  const track=add(parent,"div","week115");
  track.setAttribute("role","img");
  track.setAttribute("aria-label",count+" of 7 consecutive days toward this bonus");
  for(let i=1;i<=7;i++){
    const mark=add(track,"span",i<=count?"done115":"");
    if(i===7)mark.append(icon("crown"));
    else if(i<=count)mark.append(icon("check"));
    else mark.textContent=i;
  }
  add(parent,"div","","Sign-ins earn 5 XP automatically, plus 25 XP every seventh day in a row. Resets at midnight Pacific.");
  add(parent,"div","lifetime115",days(data.days)+" signed in · "+num(data.bonus)+" XP earned");
}

export function mountRewards115(root,data) {
  root.replaceChildren();
  const panel=add(root,"div");
  panel.id="rewards115";
  const overview=add(panel,"div","overview115");
  const head=add(panel,"div","between115");
  add(head,"h3","","Achievements");
  const summary=add(head,"span");
  function refresh(){
    overview.replaceChildren();
    training(add(overview,"div","training115"),data);
    daily(add(overview,"div","daily115"),data);
    summary.textContent=data.items.filter(i=>i.unlocked).length+" / "+data.items.length+" unlocked";
  }
  refresh();
  const filters=add(panel,"div","filters115");
  filters.setAttribute("role","group");
  filters.setAttribute("aria-label","Achievement categories");
  const status=add(panel,"div","status115");
  status.setAttribute("role","status");
  const list=add(panel,"div","rewardsList115");
  let group="login",busy=false;

  async function equip(item,button) {
    if(busy)return;
    busy=true;
    const {kind}=item, id=data[kind]===item.id?"":item.id;
    status.textContent="";
    list.setAttribute("aria-busy","true");
    button.textContent="Saving…";
    const buttons=list.querySelectorAll("button");
    for(const b of buttons)b.disabled=true;
    try{
      const result=await rpc("academy_rewards115",{op:"equip",payload:{kind,id}});
      if(result?.handle!==data.handle || result[kind]!==id || !Array.isArray(result.items) ||
        !Number.isFinite(result.todayXP) || !Number.isFinite(result.streak))throw Error();
      data=result;
      window.dispatchEvent(new CustomEvent("rewardsChanged115",{detail:data}));
      refresh();
      status.textContent=item.name+(id?" equipped.":" removed.");
    }catch{
      status.textContent="Couldn’t save your selection. Please try again.";
    }finally{
      busy=false;
      list.removeAttribute("aria-busy");
      render(button.isConnected && document.activeElement===document.body?item.id:null);
    }
  }
  function render(focusId) {
    for(const filter of filters.children)filter.setAttribute("aria-pressed",filter.dataset.group===group);
    list.replaceChildren();
    for(const item of data.items.filter(i=>i.group===group)){
      const card=add(list,"div","award115");
      const active=data[item.kind]===item.id;
      const frame=item.kind==="frame";
      if(frame)portrait(card,data.handle,item.id);
      else add(card,"span","titleIcon115").append(icon("crown"));
      const info=add(card,"div","awardInfo115");
      const type=add(info,"div","kind115",frame?"Avatar frame":"Title");
      add(info,"strong","",item.name);
      if(item.unlocked){
        card.classList.toggle("active115",active);
        if(active)type.append(" · Equipped");
        const action=active?"Remove":"Equip";
        const button=add(card,"button","equip115",action);
        button.disabled=busy;
        button.setAttribute("aria-label",action+" "+item.name);
        button.onclick=()=>equip(item,button);
        if(item.id===focusId)button.focus({preventScroll:true});
      }else{
        type.prepend(icon("lock"));
        add(card,"span","count115",num(item.value)+" / "+num(item.goal));
      }
      add(info,"span","",item.label);
      if(!item.unlocked)meter(card,item.name,item.value,item.goal);
    }
    if(!list.children.length)add(list,"div","","No achievements in this category yet.");
  }
  for(const [key,name] of Object.entries(groups)){
    const filter=add(filters,"button","",name);
    filter.dataset.group=key;
    filter.onclick=()=>{group=key;status.textContent="";render();};
  }
  render();
}
