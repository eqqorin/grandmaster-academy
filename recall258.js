import {access} from "./account.js?v=220";
import {project,publishable} from "./config.js?v=warm1";

export function connectRecall(root,eligible,context){
 const panel=root.querySelector("div");
 let serial=0;
 const valid=()=>root.open&&root.isConnected&&eligible()&&!document.getElementById("coach")?.classList.contains("hidden");
 function add(tag,label,fn){
  const item=document.createElement(tag);
  item.textContent=label;
  if(fn){item.type="button";item.onclick=fn}
  panel.append(item);
  return item;
 }
 async function load(response={}){
  if(!valid())return;
  const ticket=++serial;
  const live=()=>ticket===serial&&valid();
  panel.replaceChildren();
  add("p",response.card_id?"Checking your answer…":"Choosing a question…");
  try{
   const token=await access();
   if(!token||!live())throw Error();
   const body=JSON.stringify({...context(),...response});
   const send=path=>fetch(project+path,{method:"POST",cache:"no-store",redirect:"error",
    signal:AbortSignal.timeout(10000),headers:{Authorization:"Bearer "+token,apikey:publishable,"Content-Type":"application/json"},body});
   let r;
   try{r=await send("/functions/v1/academy-recall")}catch{}
   // Same validated RPC if the Edge gateway is unavailable. Duplicate answers are safe.
   if(!r?.ok&&live())r=await send("/rest/v1/rpc/academy_recall258");
   if(!r?.ok)throw Error();
   const data=await r.json();
   if(!live())return;
   panel.replaceChildren();
   if(data.already||typeof data.correct==="boolean"){
    if(data.already)add("p","Already recorded. Your first answer counts.");
    else{
     add("strong",(data.correct?"Correct · ":"Best answer · ")+data.answer);
     add("p",data.why);
     add("small",data.hits+" of "+data.tries+" correct on this question · Review in "+data.days+(data.days===1?" day":" days"));
    }
    add("button","Next question",()=>load()).focus({preventScroll:true});
   }else if(data.next){
    add("p","All caught up. Next review "+new Date(data.next).toLocaleString()+".");
   }else{
    add("small",data.theme+" · "+["Foundation","Application","Calculation"][data.tier]+(data.review?" · Due for review":""));
    add("h3",data.prompt);
    data.options.forEach((label,i)=>add("button",label,()=>load({card_id:data.id,choice:i+1})));
    add("small",data.retained+" of 24 answered correctly twice in a row · Practice only");
   }
  }catch{
   if(!live())return;
   panel.replaceChildren();
   add("p","Couldn’t confirm your lesson. Check your connection and try again.");
   add("button","Try again",()=>load(response));
  }
 }
 function clear(){serial++;panel.replaceChildren();root.open=false}
 root.addEventListener("toggle",()=>root.open?load():clear());
 window.addEventListener("identityChanged",clear);
 window.addEventListener("visit",e=>{if(e.detail!=="coach")clear()});
}