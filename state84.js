// Scoped to the verified player. These records are never uploaded as progress or Elo.
export const el=id=>(globalThis.academyViews ?? document).getElementById(id);
export const today=()=>Math.floor(Date.now()/86400000);
export const scope="gm84:"+window.academyLocalProfile+":";
const volatile=new Map();
export function get(key,fallback=null){
  if(volatile.has(key))return volatile.get(key);
  try{return JSON.parse(localStorage.getItem(scope+key))??fallback;}catch{return fallback;}
}
export function save(key,value){
  try{
    localStorage.setItem(scope+key,JSON.stringify(value));
    volatile.delete(key);
  }catch{
    volatile.set(key,value);
    el("prefsStatus84").textContent="Storage full or unavailable. New preferences may last only for this visit.";
  }
}
export function add(parent,tag,text){
  const node=document.createElement(tag);
  node.textContent=text;parent.append(node);return node;
}
