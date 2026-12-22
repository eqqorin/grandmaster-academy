import { mountTraining117 } from "./training117.js?v=123";
import { signedIn } from "./account.js?v=122";
import { rpc } from "./gallery.js?v=122";
import { challenge112 } from "./challenge112.js?v=122";
import { playCup117 } from "./weekly115.js?v=123";

const byId=id=>document.getElementById(id);
const dlg=byId("club117"), notice=byId("notices117"), admin=byId("adminPanel");
const request=(op,payload={})=>rpc("academy_club117",{op,payload});
const title={daily:"Beat the Founder",friends:"Friend rivalries",session:"Founder’s Challenge",training:"Training"};
const tabs={daily:"Daily",friends:"Friends",session:"Founder",training:"Training"};
const clock=new Intl.DateTimeFormat(undefined,{hour:"numeric",minute:"2-digit",timeZoneName:"short"});
const hour=d=>clock.format(new Date(d));
const date=d=>new Date(d).toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"});
const when=ev=>date(ev.starts)+" · "+hour(ev.starts);
const owner=()=>window.academyLocalProfile;
function add(root,tag,text="",cls=""){
  const n=document.createElement(tag);
  n.textContent=text;
  if(cls)n.className=cls;
  if(tag==="button")n.type="button";
  root.append(n);
  return n;
}
function action(root,label,run,cls){
  const b=add(root,"button",label,cls);b.onclick=run;return b;
}
function note(root,label=""){
  const status=add(root,"p",label,"note117");
  status.setAttribute("role","status");
  return status;
}
function section(parent,name=""){
  const s=add(parent,"section","","section117");
  if(name)add(s,"h3",name);
  return s;
}
function invite(handle){
  dlg.close();
  challenge112(handle);
}
function rivalries(root,data){
  const list=section(root,"Your friends leaderboard");
  add(list,"p","Friends earn a point for beating you and half a point for a draw. The records below show your results.");
  if(!data.friends.length){
    add(list,"p","Head-to-head records appear here for mutual friends.");
    return action(list,"Find friends",()=>{dlg.close();window.page("circle");});
  }
  const lines=add(list,"div","","rivals117");
  const header=add(lines,"div");
  for(const name of ["Friend","Wins","Draws","Losses","Pts"])add(header,"small",name);
  let rank=0,last=null;
  data.friends.forEach((f,i)=>{
    const losses=f.played-f.wins-f.draws,points=losses+f.draws/2;
    if(points!==last)rank=i+1;
    last=points;
    const line=add(lines,"div");
    const person=add(line,"div");
    add(person,"strong",(f.played?"#"+rank+"  ":"")+f.handle);
    const btn=action(person,"Challenge",()=>invite(f.handle));
    btn.setAttribute("aria-label","Challenge "+f.handle);
    for(const n of [f.wins,f.draws,losses,points])add(line,"b",n);
  });
  add(list,"small","Only completed games with moves count. Points belong to your opponent.");
}
function daily(root,data){
  const card=section(root);
  card.classList.add("gold117");
  add(card,"small","RANKED PUZZLE RUSH  ·  "+data.date+" PT");
  const played=Number.isFinite(data.mine),target=Number.isFinite(data.target);
  let headline=data.host?(played?"Your score to beat":"Set today’s score"):
    !data.founder?"Founder unavailable":!target?"The founder hasn’t played yet":
    !played?"Can you beat "+data.target+"?":data.mine>data.target?"You’re ahead by "+(data.mine-data.target):
    data.mine===data.target?"You’re tied":(data.target-data.mine+1)+" more to take the lead";
  add(card,"h3",headline);
  const scores=add(card,"div","","scores117");
  for(const [who,score] of (data.host?[["Your best",data.mine]]:[["Your best",data.mine],[data.founder||"Founder",data.target]])){
    const cell=add(scores,"div");add(cell,"span",who);add(cell,"strong",score??"—");
  }
  add(card,"p","Your best completed 3-minute Mixed run counts here and in the Weekly Cup. Scores reset at midnight Pacific.");
  const controls=add(card,"div","","actions117");
  const feedback=note(card);
  const play=action(controls,"Play 3-minute Rush",()=>playCup117(root,play,feedback),"primary");
  if(played)action(controls,"Share score",()=>share117(data.mine+" solved","Ranked 3-minute Puzzle Rush · "+data.date,"rush",feedback));
  const session=section(root,"Play the founder");
  add(session,"p","See when the next live game session is scheduled and add your name to the list.");
  action(session,"Founder’s Challenge",()=>open("session"));
}
async function share117(headline,caption,go,output){
  const {shareCard}=await import("./training.js?v=123");
  return shareCard(headline,caption,new URL("./?go="+go,location.href).href,output);
}

const problems={conflict:"A session is already scheduled. Refresh to see it.",expired:"This session changed. Refresh to see the current schedule.",
  date:"Choose a future time within the next 90 days.",limit:"Please wait a minute before refreshing."};
function schedule(root,data){
  const ev=data.event;
  const card=section(root,ev?(ev.live?"Live now":"Next session"):"No upcoming session");
  const status=note(card);
  let busy=false;
  async function change(op,payload){
    if(busy||!root.isConnected)return;
    busy=true;
    status.textContent="Updating…";
    const buttons=Array.from(card.querySelectorAll("button:not(:disabled)"));
    buttons.forEach(b=>b.disabled=true);
    try{
      const result=await request(op,payload);
      if(!root.isConnected)return;
      if(!result||result.error||typeof result.host!=="boolean"){
        status.textContent=problems[result?.error]||"Couldn’t confirm the change. Refresh to check.";
        return;
      }
      open("session");refreshHome(true);
    }catch{status.textContent="Couldn’t confirm the change. Refresh before trying again.";}
    finally{busy=false;buttons.forEach(b=>b.disabled=false);}
  }
  if(ev){
    add(card,"strong",when(ev)+" – "+hour(ev.ends),"slot117");
    if(data.host){
      add(card,"p","Players are listed in signup order. When the session starts, choose a player to check availability and send a private challenge.");
      if(!ev.players?.length)add(card,"small","No signups yet.");
      for(const player of ev.players||[]){
        const line=add(card,"div","","hostLine117");
        add(line,"b",player);
        if(ev.live)action(line,"Challenge",()=>invite(player));
      }
      action(card,"Cancel session",()=>{
        if(confirm("Cancel this session and remove its signup list?"))change("cancel",{event:ev.id});
      });
    }else{
      add(card,"p",ev.joined?"You’re on the list. Be online with your status visible to "+data.founder+" during the session. Watch Play online for their invitation.":
      "Join the list for a chance to play "+data.founder+". Only the founder sees the list. A game isn’t guaranteed.");
      add(card,"small","Direct challenges require mutual friendship or allowing challenges. Join only if you can be online.");
      action(card,ev.joined?"Leave list":"Join list",()=>change(ev.joined?"leave":"join",{event:ev.id}),ev.joined?"":"primary");
      if(ev.live&&ev.joined)action(card,"Play online",()=>{dlg.close();window.page("online");});
    }
  }else if(data.host){
    add(card,"p","Publish a session for members to join. Choose a time on this device. Each player sees it in their own time zone.");
    const form=add(card,"form","","schedule117");
    const label=add(form,"label","Start · "+Intl.DateTimeFormat().resolvedOptions().timeZone);
    const start=add(label,"input");start.type="datetime-local";start.required=true;
    const duration=add(form,"label","How long?");
    const minutes=add(duration,"select");
    for(const m of [15,30,60,90,120])minutes.add(new Option(m+" minutes",m,m===60,m===60));
    const btn=add(form,"button","Publish session","primary");btn.type="submit";
    form.onsubmit=e=>{
      e.preventDefault();
      const begins=new Date(start.value);
      if(!Number.isFinite(+begins)||begins<=new Date()||begins.getTime()>Date.now()+90*86400000){
        status.textContent=problems.date;return;
      }
      if(confirm("Publish "+when({starts:begins})+" for "+minutes.value+" minutes?"))
        change("schedule",{starts:begins.toISOString(),minutes:Number(minutes.value)});
    };
  }else add(card,"p","Check back here for the founder’s next live session. You can compete on today’s Puzzle Rush board anytime.");
  card.append(status);
}
let boundary;
const heading=add(dlg,"div","","heading115");
const row=add(heading,"div","","titleLine115");
const h2=add(row,"h2");h2.id="clubTitle117";
action(row,"×",()=>dlg.close(),"close115").setAttribute("aria-label","Close challenges");
const picker=add(heading,"div","","tabs115");
for(const [key,label] of Object.entries(tabs))action(picker,label,()=>open(key)).dataset.target=key;
async function open(tab){
  if(!signedIn()||window.inMatch||!Object.hasOwn(tabs,tab))return;
  clearTimeout(boundary);
  h2.textContent=title[tab];
  for(const btn of picker.children)btn.setAttribute("aria-pressed",String(btn.dataset.target===tab));
  dlg.querySelector(".content115")?.remove();
  const root=add(dlg,"div","Loading…","content115");
  if(!dlg.open)dlg.showModal();
  dlg.scrollTop=0;
  try{
    if(tab==="training"){
      if(root.isConnected)await mountTraining117(root);
      return;
    }
    const data=await request(tab==="session"?"session":"scores");
    if(!root.isConnected)return;
    if(!data||data.error||(tab==="session"?typeof data.host!=="boolean":!Array.isArray(data.friends)))throw Error();
    root.replaceChildren();
    const panel=add(root,"div","","competition117");
    if(tab==="daily")daily(panel,data);
    if(tab==="friends")rivalries(panel,data);
    if(tab==="session" ){
      schedule(panel,data);
      if(data.event){
        const delta=Date.parse(data.event.live?data.event.ends:data.event.starts)-Date.now();
        if(delta>0&&delta<2147482000)boundary=setTimeout(()=>{if(root.isConnected)open(tab);},delta+800);
      }
    }
    action(panel,"Refresh",()=>open(tab),"reload117");
  }catch{
    if(!root.isConnected)return;
    root.textContent="Couldn’t load this section. ";
    action(root,"Retry",()=>open(tab));
  }
}
dlg.addEventListener("close",()=>{if(!dlg.open){clearTimeout(boundary);dlg.querySelector(".content115")?.remove();}});
window.addEventListener("club117",e=>open(e.detail));
for(const b of document.querySelectorAll("[data-club117]"))b.onclick=()=>open(b.dataset.club117);
for(const name of ["visit","identityChanged","liveStart","pagehide"])window.addEventListener(name,()=>dlg.close());

// Lightweight, count-only notifications. Never cache another member's inbox.
let ready=false, generation=0, refreshAt=0, adminTimer, panelTimer;
const count=add(byId("inboxTab116"),"span","","count117");
count.hidden=true;
function jump(id,tab){
  clearInterval(panelTimer);
  const member=owner();
  window.page("account");
  let attempts=0;
  panelTimer=setInterval(()=>{
    const node=byId(id);
    if(owner()!==member||!signedIn()||byId("account").classList.contains("hidden")||++attempts>80){
      clearInterval(panelTimer);return;
    }
    if(!node||node.hidden||(!tab&&!node.querySelector("#betaApply100")))return;
    clearInterval(panelTimer);
    if(tab){
      admin.open=true;
      const button=byId(tab+"Tab116");button.click();button.focus({preventScroll:true});
    }else{
      node.querySelector("h3").tabIndex=-1;
      node.querySelector("h3").focus({preventScroll:true});
    }
    node.scrollIntoView({block:"start"});
  },100);
}
function showHome(data){
  notice.replaceChildren();
  count.hidden=!data.admin||!data.tickets;
  count.textContent=data.tickets||"";
  count.setAttribute("aria-label",(data.tickets||0)+" open tickets");
  byId("host117").hidden=!data.host;
  if(data.admin){
    if(data.tickets)action(notice,data.tickets+" open ticket"+(data.tickets===1?"":"s"),()=>jump("adminPanel","inbox"));
    if(data.pending)action(notice,data.pending+" beta application"+(data.pending===1?"":"s"),()=>jump("adminPanel","beta"));
  }
  if(data.apply){
    const key="gm-hide-offer117:"+owner();
    let hidden=false;
    try{hidden=localStorage.getItem(key)==="1";}catch{}
    if(!hidden){
      const prompt=add(notice,"div","","apply117");
      const details=add(prompt,"div");
      add(details,"strong","Earn $5 for a playtest");
      add(details,"small","Apply for one of 10 spots. Approval and test completion required. PayPal payout.");
      action(prompt,"View application",()=>jump("betaMember100"));
      action(prompt,"×",()=>{
        try{localStorage.setItem(key,"1");}catch{}
        prompt.remove();
      },"dismiss117").setAttribute("aria-label","Dismiss playtest offer");
    }
  }
  const ev=data.event;
  if(ev)action(notice,"Founder’s Challenge · "+(ev.live?"Live now":when(ev))+(ev.joined?" · Joined":""),()=>open("session"));
}
async function refreshHome(force=false){
  if(!ready||!signedIn()||window.inMatch||document.hidden||(!force&&Date.now()<refreshAt))return;
  clearTimeout(adminTimer);
  const n=++generation,member=owner();
  refreshAt=Date.now()+40000;
  try{
    const data=await request("home");
    if(n!==generation||owner()!==member||!signedIn())return;
    if(!data||data.error)throw Error();
    showHome(data);
    if(data.admin||data.event)adminTimer=setTimeout(()=>refreshHome(true),60000);
  }catch{
    if(n===generation){
      showHome({});
      adminTimer=setTimeout(()=>refreshHome(true),90000);
    }
  }
}
window.addEventListener("academyReady",()=>{ready=true;refreshHome();},{once:true});
window.addEventListener("visit",({detail})=>{
  if(detail==="home"||detail==="account")refreshHome();
});
window.addEventListener("identityChanged",()=>{
  ++generation;ready=false;clearTimeout(adminTimer);clearInterval(panelTimer);showHome({});
});
window.addEventListener("online",()=>refreshHome(true));
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshHome();});
window.addEventListener("queueUpdate117",()=>refreshHome(true));
