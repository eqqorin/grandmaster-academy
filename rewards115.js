import { mountShowcase123 } from "./showcase123.js?v=124";
import { mountTitles123, styleTitle123 } from "./titles123.js?v=123";
import { rpc } from "./gallery.js?v=123";

const groups={trial:"Tactics Trial",mate:"Checkmates",oops:"Blunders",play:"Frames"};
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

function guide117(parent,group){
  parent.textContent=({
    trial:"Reach 5, 15, 25, 50, 75 or 100 correct puzzles in one ranked run. Any phase or time control counts.",
    mate:"Finish an online game by checkmate. Resignations, forfeits and timeouts do not count.",
    oops:"Optional titles for the moves we wish we could take back. Finish an engine review from your online game history. Only your own blunders count, once per game.",
    play:"Choose a frame for your profile. Previously unlocked frames are yours to keep."
  })[group];
}
export function mountRewards115(root,data) {
  root.replaceChildren();
  const panel=add(root,"div");
  panel.id="rewards115";
  const owner=window.academyLocalProfile;
  let group="trial",busy=false;
  const available=()=>data.items;
  const notice=add(panel,"div","notice117");
  notice.setAttribute("role","status");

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
    const locked=panel.querySelectorAll(".equip115");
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
  add(head,"h3","","Title collection");
  const summary=add(head,"span");
  function refresh(){
    controls();

    const items=available();
    summary.textContent=items.filter(i=>i.unlocked).length+" / "+items.length+" unlocked";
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

  async function equip(item,button) {
    if(busy)return;
    busy=true;
    controls();

    const {kind}=item, id=data[kind]===item.id?"":item.id;
    status.textContent="";
    list.setAttribute("aria-busy","true");
    button.textContent="Saving…";
    const buttons=list.querySelectorAll("button");
    for(const b of buttons)b.disabled=true;
    try{
      const result=await rpc("academy_rewards115",{op:"equip",payload:{kind,id}});
      if(result?.handle!==data.handle || result[kind]!==id ||
        !Array.isArray(result.items))throw Error();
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

      list.removeAttribute("aria-busy");
      render(button.isConnected && document.activeElement===document.body?item.id:null);
    }
  }
  function render(focusId) {
    for(const filter of filters.children)filter.setAttribute("aria-pressed",filter.dataset.group===group);
    guide117(guide,group,data);
    list.replaceChildren();
    for(const item of available().filter(i=>i.group===group)){
      const card=add(list,"div","award115");
      const active=data[item.kind]===item.id;
      const frame=item.kind==="frame";
      if(frame)portrait(card,data.handle,item.id);
      else add(card,"span","titleIcon115").append(icon("crown"));
      const info=add(card,"div","awardInfo115");
      const type=add(info,"div","kind115",frame?"Avatar frame":"Title");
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
        add(card,"span","count115",num(item.value)+" / "+num(item.goal));
      }
      add(info,"span","",item.label);
      if(!item.unlocked)meter(card,item.name,item.value,item.goal);
    }
    if(!list.children.length)add(list,"div","","No achievements in this category yet.");
  }
  refresh();
  const categories={...groups};

  for(const [key,name] of Object.entries(categories)){
    const filter=add(filters,"button","",name);
    filter.dataset.group=key;
    filter.onclick=()=>{group=key;status.textContent="";render();};
  }
  render();
}
