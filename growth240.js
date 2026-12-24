import {project,publishable} from "./config.js?v=warm1";
import {enabled} from "./signals125.js?v=125";
import {choices} from "./options240.js";
const key="gm-test240", day=86400000, by=id=>document.getElementById(id);
export async function call(name,data={},token){
 const r=await fetch(project+"/rest/v1/rpc/academy_"+name+"240",{
 method:"POST",cache:"no-store",redirect:"error",keepalive:true,signal:AbortSignal.timeout(6000),
 headers:{apikey:publishable,"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(data)});
 if(!r.ok)throw Error("Unavailable");
 return r.status===204?null:r.json();
}
function read(){
 try{
  const item=JSON.parse(localStorage.getItem(key));
  if(enabled()&&item?.until>Date.now())return item;
  localStorage.removeItem(key);
 }catch{}
}
let queue=Promise.resolve();
const sent=new Set();
export function log(step,token){
 const item=read();
 if(!item||sent.has(step))return;
 sent.add(step);
 queue=queue.then(()=>enabled()&&call("event",{...item.data,step},token)).catch(()=>sent.delete(step));
}
function source(){
 const p=new URLSearchParams(location.search);
 let host="";
 try{host=new URL(document.referrer).hostname}catch{}
 const platforms=["youtube","tiktok","reddit","facebook","google"];
 const origin=platforms.find(x=>x===p.get("utm_source"))||platforms.find(x=>host===x+".com"||host.endsWith("."+x+".com"))||(host||p.has("utm_source")?"other":"direct");
 const tag=p.get("utm_content");
 return {origin,campaign_code:/^20\d{6}_(08_mate|12_tactic|16_elo|06_lesson)$/.test(tag)?tag:p.get("utm_campaign")==="academy_chess"?"academy_chess":"none"};
}
function display(t,arm){
 const index=arm?t.b:t.a,hero=by("challenge240"),cta=by("tryMate");
 if(t.kind==="headline")by("promise240").textContent=choices.headline[index];
 if(t.kind==="cta"){
   cta.textContent=choices.cta[index];
   if(index>=4)cta.onclick=()=>index===6?by("coachLink240").click():by("join240").click();
 }
 if(t.kind==="layout"){
   hero.dataset.layout=index;
   const target=[by("replay240"),null,by("benefits240"),by("lesson86"),by("openings90")][index];
   if(target){
     const spot=document.createComment("original position");
     target.before(spot);
     const board=by("inline240");
     board.before(target);
     spot.after(board);
   }
 }
}
export async function start(){
 let touched=false;
 const touch=()=>{touched=true};
 for(const n of ["pointerdown","keydown"])window.addEventListener(n,touch,{once:true});
 if(!enabled())return;
 const {test,quotes,...stats}=await call("landing");
 for(const [k,label] of Object.entries({players:"player profiles",games:"completed games",puzzles:"ranked puzzle solves",reviews:"recorded reviews"})){
   if(stats[k]>0){
    const item=document.createElement("span");
    item.textContent=stats[k].toLocaleString()+" "+label;
    by("figures240").append(item);
   }
 }
 for(const note of quotes||[]){
   const quote=document.createElement("blockquote");
   quote.textContent="“"+note+"” — Academy player";
   by("quotes240").append(quote);
 }
 if(!enabled()||test.kind==="paused"||touched||document.documentElement.lang.split("-")[0]!=="en"||document.querySelector("dialog[open]"))return;
 let item=read();
 if(!item||item.data.tid!==test.id){
   item={until:Date.now()+30*day,data:{v:crypto.randomUUID(),tid:test.id,variant:crypto.getRandomValues(new Uint8Array(1))[0]%2,
    screen_type:matchMedia("(max-width: 760px)").matches?"mobile":"desktop",...source()}};
   localStorage.setItem(key,JSON.stringify(item));
 }
 display(test,item.data.variant);
 log("view");
}
