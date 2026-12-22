import {styleTitle123} from "./titles123.js?v=123";
function add(parent,tag,cls,text){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(text)el.textContent=text;
  if(tag==="button")el.type="button";
  parent.append(el);
  return el;
}

function badges(parent,pins,style){
  const list=add(parent,"ul","pins123");
  list.setAttribute("aria-label","Featured achievements");
  for(const pin of pins.slice(0,3)){
    const item=add(list,"li");
    const icon=add(item,"span","seal123",pin.kind==="frame"?"♜":"♛");
    icon.setAttribute("aria-hidden","true");
    const info=add(item,"div");
    const name=add(info,"b","",pin.name);
    if(pin.kind==="title")styleTitle123(name,style);
    add(info,"small","",pin.label+(pin.goal>1?" · "+pin.goal:""));
  }
  return list;
}

export function renderShowcase123(area,look){
  const body=area.closest("#player113")?.querySelector(".personBody113");
  const cabinet=area.closest(".playerSummary")?.querySelector(".cabinet124");
  const root=body||cabinet||area.parentElement;
  if(!root)return;
  root.querySelector(":scope > .pins123")?.remove();
  if(!Array.isArray(look.pins)||!look.pins.length)return;
  const list=badges(root,look.pins,look.style);
  if(cabinet)return;
  if(body)body.prepend(list);
  else (root.querySelector(".title82")||area).after(list);
}

export function mountShowcase123(panel,initial,save){
  const box=add(panel,"details","showcase123");
  const summary=add(box,"summary","","Profile showcase");
  const count=add(summary,"span");
  add(box,"p","","Choose up to three earned achievements. Other players see them on your profile in the order you pick.");
  const preview=add(box,"div","preview123");
  const picker=add(box,"div","picker123");
  const actions=add(box,"div","pinActions123");
  const clear=add(actions,"button","","Clear");
  const submit=add(actions,"button","save123","Save showcase");
  const note=add(box,"div","pinNote123");
  note.setAttribute("role","status");
  let data=initial, busy=false, saved=(initial.pins||[]).map(x=>x.id), ids=saved.slice();
  function paint(){
    const choices=data.items.filter(x=>x.unlocked);
    count.textContent=ids.length+" / 3";
    preview.replaceChildren();
    if(ids.length)badges(preview,ids.map(id=>choices.find(x=>x.id===id)).filter(Boolean),data.style);
    for(const item of choices){
      let button=Array.from(picker.children).find(b=>b.dataset.pin===item.id);
      if(!button){
        button=add(picker,"button","",item.name);
        button.dataset.pin=item.id;
        button.onclick=()=>{
          if(busy)return;
          if(ids.includes(item.id))ids=ids.filter(id=>id!==item.id);
          else if(ids.length<3)ids.push(item.id);
          note.textContent="";
          paint();
        };
      }
      const selected=ids.includes(item.id);
      button.setAttribute("aria-pressed",String(selected));
      button.disabled=busy||(!selected&&ids.length===3);
    }
    clear.disabled=busy||!ids.length;
    submit.disabled=busy||ids.join()===saved.join();
  }
  clear.onclick=()=>{ids=[];note.textContent="";paint();};
  submit.onclick=async()=>{
    if(busy)return;
    note.textContent="Saving…";
    if(await save({ids:ids.slice()})){
      note.textContent=ids.length?"Showcase saved.":"Showcase cleared.";
    }else note.textContent="Couldn’t save. Check your connection and try again.";
  };
  return (next,locked)=>{
    busy=locked;
    const pins=(next.pins||[]).map(x=>x.id);
    if(ids.join()===saved.join())ids=pins.slice();
    saved=pins;
    data=next;
    paint();
  };
}
