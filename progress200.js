import {get,save,today,add} from "./state84.js?v=84";
import {history99,summarize} from "./coach99.js?v=170";
import {drills,trainFocus200} from "./training.js?v=123";
import {compareTen,recurring} from "./metrics200.js";

const root=(globalThis.academyViews ?? document).getElementById("progress200");
const pct=x=>x.toFixed(1)+"%";
function show(){
  if(!root||window.inMatch)return;
  const day=today(),games=history99(get("memory85",[]),day);
  const focus=recurring(drills(100),day);
  root.replaceChildren();
  root.hidden=!games.length&&!focus;
  if(root.hidden)return;
  const week=games.filter(g=>g.day>day-7);
  const report=summarize(week);
  add(root,"small","MY COACH  /  LAST 7 DAYS");
  add(root,"h3",week.length?week.length+" reviewed · "+pct(report.accuracy)+" accuracy":"Review a game to start this week");
  if(focus){
    add(root,"p",focus.theme+" appeared in "+focus.count+" saved games. Try the positions again.");
    const btn=add(root,"button","Train "+focus.cards.length+(focus.cards.length===1?" position":" positions"));
    btn.className="primary";
    btn.onclick=()=>trainFocus200(focus.cards);
  }
  const [now,before]=compareTen(games);
  const detail=add(root,"details","");
  add(detail,"summary",games.length<20?"Blunder trend · "+games.length+"/20 reviews":"Blunders per 100 moves · last 10 vs previous 10");
  for(const [label,s] of [["Latest",now],["Earlier",before]]){
    if(s.moves)add(detail,"p",label+" "+s.games+" · "+s.errors+" in "+s.moves+" moves ("+pct(s.rate)+")");
  }
  add(detail,"small",before.games===10?
    "Change per 100 moves · "+(now.rate>before.rate?"+":"")+(now.rate-before.rate).toFixed(1):
    "Review "+(20-games.length)+" more distinct games for two complete groups of ten.");
  const date=new Date(day*86400000),month=date.toISOString().slice(0,7);
  const count=Math.min(5,games.filter(g=>new Date(g.day*86400000).toISOString().slice(0,7)===month).length);
  const badge=["Sapphire","Amethyst","Jade","Pearl","Emerald","Coral","Ruby","Peridot","Amber","Opal","Topaz","Frost"][date.getUTCMonth()];
  const key="medal200:"+month;
  if(count===5&&!get(key))save(key,true);
  const earned=get(key),line=add(root,"p",earned?"♛ "+badge+" crown earned · "+month:"Monthly challenge · Review 5 games · "+count+"/5");
  if(earned){line.className="crown200";line.style.setProperty("--hue",String(date.getUTCMonth()*30));}
  const collection=[];
  for(let i=1;i<=11;i++){
    const past=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()-i,1)).toISOString().slice(0,7);
    if(get("medal200:"+past))collection.push(past);
  }
  if(collection.length)add(detail,"p","Previous crowns on this device · "+collection.join(" · "));
}
window.addEventListener("visit",e=>{if(e.detail==="coach")show()});
window.addEventListener("recallChanged",()=>{if(!window.inMatch&&root?.getClientRects().length)show()});
