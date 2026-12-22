import { mountShowcase123 } from "./showcase123.js?v=123";
import { mountTitles123, styleTitle123 } from "./titles123.js?v=123";
import { rpc } from "./gallery.js?v=122";

const groups = {login:"Sign-in", play:"Play", weekly:"Weekly", referral:"Invites"};
const shapes = {
  chest:"M3 11V8q0-5 9-5t9 5v3M2 11h20v9a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1zM7 4v7m10-7v7M6 11v10m12-10v10M10 11h4v5h-4z",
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
  const title=add(info,"div","",current("title")||"No title equipped");
  if(current("title"))styleTitle123(title,data.style);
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
  add(parent,"div","lifetime115",days(data.days)+" signed in · "+num(data.bonus)+(data.chest?" total reward XP":" XP earned"));
}

function chest117(root,data,busy,open,collection) {
  root.replaceChildren();
  if(!data.chest)return;
  const {opened,prize,xp}=data.chest;
  const item=data.items.find(i=>i.id===prize);
  const art=add(root,"span","chestArt117");
  art.append(icon(opened?"check":"chest"));
  const info=add(root,"div","chestInfo117");
  add(info,"strong","",opened?"+"+num(xp)+" XP"+(item?" · "+item.name:""):"Daily mystery chest");
  add(info,"div","",opened?"Opened today. Next chest at midnight Pacific.":"Free once a day. Earn 5–50 XP and a chance at a title or frame.");
  const button=add(root,"button","chestAction117",opened?"Collection":"Open chest");
  button.disabled=busy;
  button.onclick=opened?collection:open;
}

function guide117(parent,group,data){
  parent.replaceChildren();
  if(group==="youtube" && data.youtube){
    const {current,best,today}=data.youtube;
    const line=add(parent,"div","between115");
    add(line,"strong","","YouTube streak · "+days(current));
    add(line,"b","","Best · "+days(best));
    add(parent,"div","",today==="solved"?"Today counts toward your streak.":today==="none"?
      "No challenge published yet today.":"Solve one of today’s challenges to count this day.");
    add(parent,"div","","One solve per Pacific day keeps your streak going. Days without a published challenge are skipped.");
    const link=document.querySelector("#youtubeHome108 [data-youtube106]");
    if(link){
      const view=add(parent,"button","record115","YouTube challenges");
      view.append(icon("arrow"));
      view.onclick=()=>{parent.closest("dialog")?.close();link.click();};
    }
  }
  if(group==="chest" && data.chest){
    const owned=data.items.filter(i=>i.group==="chest"&&i.unlocked).length;
    const remaining=7-data.chest.count%7;
    add(parent,"strong","",num(owned)+" of 4 collected");
    add(parent,"div","",owned===4?"Your collection is complete. Open a chest daily for XP.":
      "Every seventh chest guarantees a new item. "+num(remaining)+(remaining===1?" chest":" chests")+" until the next guarantee.");
  }
  if(group==="prestige" && data.level){
    add(parent,"strong","","Prestige · Level "+num(data.level));
    add(parent,"div","","Prestige frames are permanent. Levels reflect synced training and reward XP. Equip a frame to show it on your profile.");
  }
}

export function mountRewards115(root,data) {
  root.replaceChildren();
  const panel=add(root,"div");
  panel.id="rewards115";
  const owner=window.academyLocalProfile;
  let group="login",busy=false;
  const chest=add(panel,"div","chest117");
  const notice=add(panel,"div","notice117");
  notice.setAttribute("role","status");
  const overview=add(panel,"div","overview115");
  const titles=mountTitles123(panel,data,style=>saveProfile("style",style));
  const showcase=mountShowcase123(panel,data,choices=>saveProfile("showcase",choices));
  function controls(){
    titles(data,busy);
    showcase(data,busy);
  }
  async function saveProfile(op,payload){
    if(busy||window.academyLocalProfile!==owner)return false;
    busy=true;
    controls();
    const locked=panel.querySelectorAll(".equip115,.chest117 button:enabled");
    for(const b of locked)b.disabled=true;
    try{
      const result=await rpc("academy_rewards115",{op,payload});
      if(window.academyLocalProfile!==owner||result?.handle!==data.handle||!Array.isArray(result.items))return false;
      if(op==="style"&&(result.style?.color!==payload.color||result.style?.font!==payload.font))return false;
      if(op==="showcase"&&result.pins?.map(p=>p.id).join()!==payload.ids.join())return false;
      data=result;
      window.dispatchEvent(new CustomEvent("rewardsChanged115",{detail:data}));
      return true;
    }catch{return false;}
    finally{
      busy=false;
      for(const b of locked)b.disabled=false;
      if(panel.isConnected){refresh();render();}
    }
  }
  const head=add(panel,"div","between115");
  add(head,"h3","","Achievements");
  const summary=add(head,"span");
  function refresh(){
    controls();
    overview.replaceChildren();
    chest117(chest,data,busy,claim,showCollection);
    training(add(overview,"div","training115"),data);
    daily(add(overview,"div","daily115"),data);
    summary.textContent=data.items.filter(i=>i.unlocked).length+" / "+data.items.length+" unlocked";
  }
  const filters=add(panel,"div","filters115");
  filters.setAttribute("role","group");
  filters.setAttribute("aria-label","Achievement categories");
  const status=add(panel,"div","status115");
  status.setAttribute("role","status");
  const list=add(panel,"div","rewardsList115");
  const guide=document.createElement("div");
  guide.className="guide117";
  list.before(guide);
  function showCollection(){
    group="chest";
    status.textContent="";
    render();
    const tab=filters.querySelector('[data-group="chest"]');
    tab?.focus({preventScroll:true});
    filters.scrollIntoView({block:"center"});
  }
  async function claim(){
    if(busy||data.chest?.opened)return;
    busy=true;
    controls();
    notice.textContent="";
    const button=chest.querySelector("button");
    button.disabled=true;
    button.textContent="Opening…";
    for(const b of list.querySelectorAll(".equip115"))b.disabled=true;
    try{
      let result=await rpc("academy_rewards115",{op:"chest",payload:{day:data.day}});
      // A tab left open over midnight must never spend the new day's chest
      // automatically. Refresh the state and require a fresh click.
      const stale=result?.error==="refresh";
      if(stale)result=await rpc("academy_rewards115",{op:"checkin",payload:{}});
      if(result?.handle!==data.handle || !Array.isArray(result.items) || !result.chest ||
        !Number.isSafeInteger(result.bonus) || (!stale && !result.chest.opened))throw Error();
      if(window.academyLocalProfile!==owner)return;
      data=result;
      window.dispatchEvent(new CustomEvent("rewardsChanged115",{detail:data}));
      if(!panel.isConnected)return;
      const award=data.items.find(i=>i.id===data.chest.prize);
      if(stale)notice.textContent="Your rewards have been refreshed for today.";
      else{
        if(award)group="chest";
        notice.textContent="Chest opened. "+num(data.chest.xp)+" XP"+(award?" and "+award.name:"")+" earned.";
        notice.classList.add("read117");
      }
    }catch{
      notice.classList.remove("read117");
      notice.textContent="Couldn’t confirm the reward. Try again to check today’s chest.";
    }finally{
      busy=false;
      if(panel.isConnected){
        refresh();
        render();
        if(document.activeElement===document.body)chest.querySelector("button")?.focus({preventScroll:true});
      }
    }
  }
  async function equip(item,button) {
    if(busy)return;
    busy=true;
    controls();
    const opener=chest.querySelector("button");
    if(opener)opener.disabled=true;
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
      if(window.academyLocalProfile!==owner)return;
      data=result;
      window.dispatchEvent(new CustomEvent("rewardsChanged115",{detail:data}));
      refresh();
      status.textContent=item.name+(id?" equipped.":" removed.");
    }catch{
      status.textContent="Couldn’t save your selection. Please try again.";
    }finally{
      busy=false;
      controls();
      const current=chest.querySelector("button");
      if(current)current.disabled=false;
      list.removeAttribute("aria-busy");
      render(button.isConnected && document.activeElement===document.body?item.id:null);
    }
  }
  function render(focusId) {
    for(const filter of filters.children)filter.setAttribute("aria-pressed",filter.dataset.group===group);
    guide117(guide,group,data);
    list.replaceChildren();
    for(const item of data.items.filter(i=>i.group===group)){
      const card=add(list,"div","award115");
      const active=data[item.kind]===item.id;
      const frame=item.kind==="frame";
      if(frame)portrait(card,data.handle,item.id);
      else add(card,"span","titleIcon115").append(icon("crown"));
      const info=add(card,"div","awardInfo115");
      const type=add(info,"div","kind115",item.group==="prestige"?"Prestige frame":frame?"Avatar frame":"Title");
      const name=add(info,"strong","",item.name);
      if(!frame&&item.unlocked)styleTitle123(name,data.style);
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
        if(group!=="chest")add(card,"span","count115",num(item.value)+" / "+num(item.goal));
      }
      add(info,"span","",item.label);
      if(!item.unlocked&&group!=="chest")meter(card,item.name,item.value,item.goal);
    }
    if(!list.children.length)add(list,"div","","No achievements in this category yet.");
  }
  refresh();
  const categories={...groups};
  if(data.chest){
    Object.assign(categories,{chest:"Chest",youtube:"YouTube",prestige:"Prestige"});
    filters.classList.add("extended117");
  }
  for(const [key,name] of Object.entries(categories)){
    const filter=add(filters,"button","",name);
    filter.dataset.group=key;
    filter.onclick=()=>{group=key;status.textContent="";render();};
  }
  render();
}
