import {connectRecall} from "./recall258.js";
import {renderMonthly262,renderWeekly,dailyGoals259,renderGoals259} from "./weekly257.mjs";
import {studyRating264} from './path264.mjs';
import {mergeCoach254} from "./devices246.js";
import {calendarDay,selectDaily,dailyState351,dailyBank264,topicMotifs264,motifNames264} from "./daily254.mjs";
import {el,today,get,save,add,scope} from "./state84.js?v=84";
import {guide84,startPlan84} from "./academy.js?v=170";
import {puzzles} from "./library-data.js?v=76";
import {drills,recallQueue,openDrill,accuracy,record} from "./training.js?v=123";

const goals=["All-around play","Tactics","King safety","Endgames","Openings"];
const prefs={layout:"auto",goal:"0",eco:false,assist:false,blind:false,depth:"8",pv:"1"};
const active=id=>!el(id).classList.contains("hidden");
const btn=(id,label,fn)=>{el(id).textContent=label;el(id).onclick=fn;};
for(const name of ["goal84","want84"])goals.forEach((label,i)=>el(name).add(new Option(label,String(i))));
for(const [name,initial] of Object.entries(prefs)){
  const c=el(name+"84"),field=c.type==="checkbox"?"checked":"value";
  c[field]=get(name,initial);
  c.onchange=()=>{
    save(name,c[field]);apply();
    if(name!=="eco" && name!=="blind")window.dispatchEvent(new Event("save85"));
    if(name==="goal"||name==="layout")home();
    el("prefsStatus84").textContent="Saved for this account on this device.";
  };
}
const reviewLines=el("reviewLines123");
for(const option of el("pv84").options)reviewLines.add(option.cloneNode(true));
reviewLines.onchange=()=>{
  el("pv84").value=reviewLines.value;
  el("pv84").dispatchEvent(new Event("change"));
};
function apply(){
  if(!el("pv84").value)el("pv84").value="1";
  if(!reviewLines.disabled)reviewLines.value=el("pv84").value;
  window.academyEco=el("eco84").checked;
  window.academyConditions=el("assist84").checked;
  document.body.classList.toggle("economy84",window.academyEco);
  document.body.classList.toggle("blind84",el("blind84").checked);
  if(!el("depth").disabled)el("depth").value=el("depth84").value;
}
apply();
el("clear84").onclick=()=>{
  try{localStorage.removeItem(scope+"cache");el("prefsStatus84").textContent="Saved review cache cleared. Training cards kept.";}
  catch{el("prefsStatus84").textContent="Browser storage unavailable.";}
};
function focus(view){
  const b=document.body,old=b.dataset.focus84;
  if(!old && (!view || !active(view) || (view==="online"&&el("match").hidden)))return;
  if(old)delete b.dataset.focus84;
  else b.dataset.focus84=view;
  el("exit84").hidden=!!old;
  const board=el(old==="arena"||view==="arena"?"aboard":"liveBoard");
  if(!old&&document.fullscreenEnabled && !document.fullscreenElement){
    document.documentElement.requestFullscreen?.().catch(()=>{});
  }else if(old&&document.fullscreenElement===document.documentElement){
    document.exitFullscreen().catch(()=>{});
  }
  if(!old)el("exit84").focus({preventScroll:true});
  else if(active(old))board.querySelector("button")?.focus({preventScroll:true});
}
const leave=()=>{if(document.body.dataset.focus84)focus();};
el("exit84").onclick=leave;
document.addEventListener("fullscreenchange",()=>{if(!document.fullscreenElement)leave();});
el("focusArena84").onclick=()=>focus("arena");
el("focusOnline84").onclick=()=>focus("online");
for(const event of ["result84","identityChanged","offline"])window.addEventListener(event,leave);
const shortcuts=[
  ["Focus mode","f",()=>focus(active("arena")?"arena":"online")],
  ["Blindfold in practice","b",()=>{if(active("arena"))el("blind84").click();}],
  ["Flip practice or review","x",()=>{if(active("arena"))el("aflip").click();else if(active("gameReview"))el("flip70").click();}],
  ["Previous review move","j",()=>{if(active("gameReview"))el("reviewPrev").click();}],
  ["Next review move","k",()=>{if(active("gameReview"))el("reviewNext").click();}]
];
const defaults=shortcuts.map(s=>s[1]);
let keys=get("keys",defaults);
function bindings(){
  el("keys84").replaceChildren();
  shortcuts.forEach(([label],i)=>{
    const field=add(add(el("keys84"),"label",label),"input","");
    field.value=keys[i];field.maxLength=1;field.placeholder="Off";
    field.onchange=()=>{
      const value=field.value.trim().toLowerCase();
      if(value&&(!/^[a-z0-9]$/.test(value)||keys.some((k,j)=>i!==j&&value===k))){
        field.value=keys[i];el("prefsStatus84").textContent="Choose an unused letter or number.";return;
      }
      keys=keys.slice();keys[i]=field.value=value;save("keys",keys);
      el("prefsStatus84").textContent="Shortcut saved on this device.";
    };
  });
}
bindings();
el("defaults84").onclick=()=>{keys=defaults;save("keys",keys);bindings();};
window.addEventListener("keydown",e=>{
  if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.isComposing||e.defaultPrevented||
     e.target.closest?.("input,textarea,select,[contenteditable]")||document.querySelector("dialog[open]"))return;
  if(e.key==="Escape")return leave();
  if(document.body.classList.contains("locked81")||!["online","arena","gameReview"].some(active))return;
  const i=keys.indexOf(e.key.toLowerCase());
  if(i!==-1){e.preventDefault();shortcuts[i][2]();}
});

const week=key=>get(key,[]).filter(x=>x.day>today()-7 && x.day<=today());
function remember(key,id,summary){
  const old=get(key,[]),prior=old.find(x=>x.id===id);
  save(key,[{id,day:prior?.day??today(),...summary},...old.filter(x=>x.id!==id)].slice(0,120));
}
const player254=window.academyLocalProfile;
const current254=()=>player254&&player254!=="guest"&&player254===window.academyLocalProfile&&!window.inMatch;
function updateCoach254(delta){
  if(!current254())return;
  const prior=get("coach254"),next=mergeCoach254(prior,delta);
  if(JSON.stringify(next)===JSON.stringify(prior))return;
  save("coach254",next);
  window.dispatchEvent(new CustomEvent("archive246",{detail:{owner:player254,op:"plan",data:{coach254:delta}}}));
}
function seedCoach254(){
  if(!current254()||get("seed254"))return;
  const known=new Set((get("coach254")?.games||[]).map(g=>g.id));
  const games=get("reviews",[]).slice(0,20).filter(r=>!known.has(r.id)).map((r,i)=>({
    id:r.id,at:r.day*86400000+20-i,themes:[...new Set(r.themes||[])]
  }));
  if(games.length)updateCoach254({games});
  save("seed254",true);
}
window.addEventListener("reviewCardsChanged",({detail:{source,rows,cards}})=>{
  if(!current254()||!rows.length)return;
  seedCoach254();
  const themes=[...new Set(cards.map(c=>c.theme))].sort();
  const history=get("coach254");
  const prior=history?.games?.find(g=>g.id===source)||history?.weeks257?.find(g=>g.id===source);
  if(!prior||JSON.stringify(themes)!==JSON.stringify(prior.themes))
    updateCoach254({games:[{id:source,at:prior?.at??Date.now(),updated:Date.now(),themes}]});
  remember("reviews",source,{moves:rows.length,score:rows.length?accuracy(rows):null,
    themes:cards.map(c=>c.theme),blunders:rows.filter(r=>r.label==="Blunder").length});
});
window.addEventListener("mastery84",()=>record("exercise"));
function observe(game,id){
  if(!["w","b"].includes(game.side)||get("played",[]).some(x=>x.id===id))return;
  const {moves,pgn,result,side}=game;
  const win=(result==="1-0"&&side==="w")||(result==="0-1"&&side==="b");
  remember("played",id,{win});
  const task=()=>{
    if(window.inMatch){setTimeout(task,15000);return;}
    const worker=new Worker("./scout84.js?v=84",{type:"module"});
    worker.onmessage=({data})=>{
      worker.terminate();
      if(data)remember("played",id,{win,...data});
    };
    worker.onerror=()=>worker.terminate();
    worker.postMessage({moves,pgn,side});
  };
  if(window.requestIdleCallback)requestIdleCallback(task,{timeout:2000});else setTimeout(task,100);
}
window.addEventListener("completed68",({detail:{game}})=>observe(game,game.id));
window.addEventListener("practiceFinished",({detail})=>{if(detail.name!=="Practice")observe(detail,"p"+detail.stamp);});
const sum=(list,k)=>list.reduce((n,r)=>n+Number(r[k]||0),0);
const level=()=>get("rating",800);
let focus258="";
if(el("recall258"))connectRecall(el("recall258"),current254,()=>({
 focus:focus258,rating:Math.max(100,Math.min(4000,Math.round(studyRating264(window.academyHome84?.rating||level()))||800))
}));
function tier(){
  const v=el("layout84").value;
  return v!=="auto"?v:level()<800?"Beginner":level()<1600?"Intermediate":"Advanced";
}
function insight(){
  const counts=new Map();
  const games=week("played");
  const focus=window.coachFocus85?.();
  if(focus)return focus;
  const measured=window.dnaFocus97?.();
  if(measured)return measured;
  for(const t of week("reviews").flatMap(x=>x.themes))counts.set(t,(counts.get(t)||0)+1);
  const [topic,n]=[...counts].sort((a,b)=>b[1]-a[1])[0]||[];
  if(topic)return [topic,n+" position"+(n===1?"":"s")+" to revisit from your reviews in the last seven days."];
  if(sum(games,"mated"))return ["Prevent checkmate","You were mated in a recent game. Count escape squares before you attack."];
  if(sum(games,"loose"))return ["Protect your pieces","A piece you moved was taken without an immediate recapture. Check whether the trade was worth it."];
  if(sum(games,"checks")>=3)return ["King safety","You faced multiple checks in recent games. Look for ways to close the lines to your king."];
  const c=recallQueue()[0];
  if(c)return [c.theme,"You have a position ready to retry."];
  return [goals[+el("goal84").value],"Review a finished game to add your own positions."];
}
const guide=()=>guide84(tier(),+el("goal84").value);
function bot(){
  if(el("ahistory").textContent.trim() && !confirm("Replace the current practice position with a new game?"))return;
  page("arena");el("amode").value="basic";el("aside").value="w";el("apos").value="start";
  el("learnPanel").open=true;el("areset").click();
}
window.academyGuide84=()=>get("rating") || el("layout84").value!=="auto" ? guide():null;
function coachHistory351(){
  const data=get("coach254")||{};
  const known=new Set([...(data.games||[]),...(data.weeks257||[])].map(g=>g.id));
  const legacy=get("reviews",[]).filter(r=>!known.has(r.id)&&r.day>=today()-100)
    .map(r=>({id:r.id,at:r.day*86400000,themes:r.themes}));
  return {...data,weeks257:[...legacy,...(data.weeks257||[])]};
}
let midnight351;
function home(){
  clearTimeout(midnight351);
  if(current254()&&active("home"))midnight351=setTimeout(refreshDaily254,new Date().setHours(24,0,1,0)-Date.now());
  const t=tier(),intro=get("intro",false);
  const greeting=el("me78")?.querySelector(".welcome206");
  if(greeting)greeting.textContent=intro?"Welcome":"Welcome back";
  el("welcome84").hidden=!intro;el("homePlan84").hidden=intro;
  const quick=el("continue264"),meter=el("homeDaily351");
  const [defaultTopic,reason]=insight();
  const history=current254()?coachHistory351():{};
  const day=calendarDay();
  const weeklyTopic=history.games?.length||history.weeks257?.length?dailyGoals259(history,day).weeklyTopic:null;
  const {resume,solved,requested:topic,focus}=dailyState351({history,day,weeklyTopic,defaultTopic,saved:current254()?get("session"):null});
  const n=solved.size;
  meter.value=n;
  meter.hidden=!resume;
  quick.dataset.training351=resume?(n<5?"Resume · "+n+"/5":"5/5 puzzles solved"):"";
  quick.textContent=quick.dataset.training351||quick.dataset.replay351||"Today’s training";
  if(intro){
    el("want84").value=el("goal84").value;
    el("introLesson84").textContent="Your first lesson · "+guide().name;
    return;
  }
  el("homeTag84").textContent=t+" · "+goals[+el("goal84").value];
  const milestone=get("milestone");
  if(milestone?.day===today())el("homeTag84").textContent="★ "+milestone.elo+" Elo reached · "+t;
  const heading=el("homeFocus84"),note=el("homeNote84");
  if(resume||focus||defaultTopic!==goals[0]||t!=="Advanced"){
    heading.textContent=topic;
    note.textContent=resume?(n===5?"You solved all five puzzles today.":n+" of 5 puzzles solved. Pick up where you left off."):
      focus?"Five puzzles based on your game reviews.":defaultTopic===goals[0]?"Start with five puzzles at your level.":
      defaultTopic===goals[+el("goal84").value]?"Five puzzles for your chosen goal.":reason;
    btn("homePrimary84",n===5?"View training":resume?"Resume training":"Today’s training",()=>page("coach"));
    if(t==="Beginner")btn("homeSecondary84","Play basic bot",bot);
    else btn("homeSecondary84","Review games",()=>page("journal84"));
  }else{
    heading.textContent="Prepare your next game";
    note.textContent="Compare openings and rating trends or study a game with Stockfish.";
    btn("homePrimary84","Opening stats",()=>{el("openings84").open=true;page("journal84");});
    btn("homeSecondary84","Deep analysis",()=>{if(!el("depth").disabled)el("depth").value=String(Math.max(16,+el("depth84").value));el("review78").click();});
  }
}
el("want84").onchange=()=>{el("goal84").value=el("want84").value;el("goal84").onchange();};
el("skip84").onclick=()=>{save("intro",false);home();};
el("take84").onclick=()=>{el("skip84").click();guide().open();};
window.addEventListener("home84",({detail:data})=>{
  if(Number.isFinite(data.rating)&&data.rating>0){
    const prev=get("rating");
    if(prev&&Math.floor(prev/100)<Math.floor(data.rating/100))save("milestone",{day:today(),elo:Math.floor(data.rating/100)*100});
    save("rating",data.rating);
  }
  home();
  try{
    const key="gm-live84:"+window.academyLocalProfile;
    if(data.active && data.active===sessionStorage.getItem(key) && active("home") && !location.hash && !location.search)page("online");
    else if(!data.active)sessionStorage.removeItem(key);
  }catch{}
});
home();

const target=topicMotifs264;
const names={mateIn1:"mates in one",mateIn2:"mates in two",mateIn3:"mates in three",rookEndgame:"rook endings",
  pawnEndgame:"pawn endings",fork:"forks",pin:"pins",skewer:"skewers",discoveredAttack:"discovered attacks",sacrifice:"sacrifices",...motifNames264};
function build(bank,weeklyTopic,supportTopic){
  seedCoach254();
  const [defaultTopic,defaultWhy]=insight(),t=tier();
  const primary=target[defaultTopic]||(t==="Advanced"?"sacrifice":t==="Intermediate"?"pin":"mateIn1");
  const secondary=primary==="fork"?"pin":t==="Advanced"?"mateIn3":"fork";
  const plan=selectDaily({bank,weeklyTopic,supportTopic,history:get("coach254",{games:[]}),day:calendarDay(),
    rating:studyRating264(window.academyHome84?.rating||level()),defaultTopic,defaultWhy,primary,secondary,
    queue:recallQueue(),saved:get("session")});
  save("session",plan);
  return plan;
}
function track254(plan,id,ok){
  if(!current254()||plan.day!==calendarDay()||get("session")?.key!==plan.key)return;
  plan.started=true;
  plan.start??=Date.now();
  save("session",plan);
  const {day,ids,done,focus}=plan;
  const trials=ids.includes(id)&&!(get("coach254")?.trials||[]).some(t=>t.day===day&&t.id===id)
    ?[{day,id,at:Date.now(),ok}]:[];
  updateCoach254({workout:{day,ids,start:plan.start,done:[...done],focus},trials});
}
function report(){
  const r=el("report84"),matches=week("played"),reviews=week("reviews").filter(x=>x.moves);
  r.replaceChildren();
  const lines=drills(100).filter(c=>typeof c.firstWin==="boolean");
  const recovered=lines.filter(c=>c.firstWin).length;
  const recent=reviews.length?Math.round(reviews.reduce((s,x)=>s+x.score*x.moves,0)/sum(reviews,"moves")):null;
  const count=(n,word)=>n+" "+word+(n===1?"":"s");
  add(r,"p","Last 7 days · "+count(matches.length,"game")+" finished here · "+count(sum(matches,"win"),"win"));
  add(r,"p",reviews.length?count(reviews.length,"distinct game review")+" · "+recent+"% accuracy · "+count(sum(reviews,"blunders"),"blunder"):
    "Complete a game review to see accuracy and recurring mistakes.");
  const [topic,why]=insight();
  add(r,"p",topic+" · "+why);
  add(r,"strong",lines.length?Math.round(100*recovered/lines.length)+"% wins against previous mistakes":"Your first retry will start your recovery record.");
  add(r,"p",recovered+" of "+lines.length+" saved mistakes solved without help on the first completed retry. Includes earlier weeks.");
  add(r,"small","Review stats follow your selected color. Recent reviews and training sync with your account.");
  const rewards=add(r,"button","Profile rewards");
  rewards.onclick=()=>{page("account");el("custom82").open=true;el("custom82").scrollIntoView({block:"center"});};
}
function progress256(plan){
  const root=el("trend256"),rows=plan.ranked.filter(r=>r.count>=2);
  const active=rows.find(r=>r.topic===plan.topic);
  const compare=r=>r.before+" of "+r.size+" earlier games → "+r.recent+" of "+r.size+" latest";
  const total=plan.ranked[0]?.total||get("coach254")?.games?.length||0;
  const line=active?.ready?active.status+" · "+compare(active):
    total<6?"Review "+(6-total)+" more distinct "+(total===5?"game":"games")+" to compare two groups of three.":
    rows.length?"See how your other mistakes are changing below.":"No repeated mistakes in these reviews yet.";
  el("trendLead256").textContent=line;
  const open=root.querySelector("details")?.open||false;
  root.replaceChildren();
  const mix=plan.share+" of 5 puzzles focus on "+names[plan.first]+". ";
  const next=plan.nextTopic;
  const reason=plan.started&&next&&(plan.upcoming||plan.nextShare!==plan.share)?
    "Next set · "+plan.nextShare+" of 5 for "+next.toLowerCase()+" if this trend holds.":
    plan.share===4?"This mistake appeared more often.":plan.share===2?"You’re seeing this less often, so there’s more room for other skills.":
    plan.share===1?"One refresher keeps the idea familiar.":"The other two cover a second skill.";
  add(root,"p",mix+reason);
  const panel=add(root,"details","");panel.open=open;
  add(panel,"summary","Progress by mistake"+(rows.length?" · "+rows.length:""));
  if(rows.length){
    for(const r of rows){
      const row=add(panel,"div","");row.className="trendRow256";
      add(row,"strong",r.topic);
      add(row,"span",r.status);
      add(row,"small",r.ready?compare(r):r.count+" of "+r.total+" reviewed games");
    }
  }else add(panel,"p","A mistake needs to appear in two different games before it shows up here.");
  add(panel,"small","Each game counts once per theme. I compare the latest 3–5 reviews with the same number before them. A game can have no opportunity for a particular tactic.");
  const {n,clean,adjustment}=plan.difficulty;
  add(panel,"strong","First tries · "+names[plan.first]);
  add(panel,"p",n?clean+" of "+n+" solved on the first try over the previous 14 days. "+
    (adjustment>0?"I’ll aim 100 puzzle rating points higher.":adjustment<0?"I’ll aim 100 puzzle rating points lower.":n<5?"I need five attempts before changing difficulty.":"Difficulty stays near your rating."):
    "Practice results adjust difficulty after five attempts in this theme. Your player rating stays unchanged.");
}

let serial=0,refresh254;
function refreshDaily254(){
  clearTimeout(refresh254);
  refresh254=setTimeout(()=>{
    if(!current254())return;
    if(el("coach")?.isConnected&&active("coach"))workout();
    else if(el("home")?.isConnected&&active("home"))home();
  },100);
}
window.addEventListener("coachRestored254",e=>{if(e.detail===player254)refreshDaily254()});
window.addEventListener("storage",e=>{if(e.key===scope+"coach254"||e.key===scope+"session"&&active("home"))refreshDaily254()});
window.addEventListener("recallChanged",refreshDaily254);
window.addEventListener("progressLive286",({detail:{changed}})=>{
 if(!current254())return;
 if(changed.some(k=>["reviews","played","drills","plan124","coach254","session","memory85","ratings85","patterns","daily246","gm-study"].includes(k))){
   if(active("home"))home();
   if(active("coach"))refreshDaily254();
 }
});
window.addEventListener("studyLevel264",refreshDaily254);
window.addEventListener("home84",()=>{if(active("coach"))refreshDaily254()});
let midnight259;
async function workout(){
  clearTimeout(midnight259);
  let goals;
  el("goals259").hidden=el("review259").hidden=true;
  const ticket=++serial;
  report();
  if(current254()){
    seedCoach254();
    const history=coachHistory351();
    renderWeekly(el("summary257"),history);
    renderMonthly262(el("monthly262"),history,async(name,args)=>{
      const {rpc}=await import("./gallery.js?v=123");
      if(current254()&&active("coach"))return rpc(name,args);
    },()=>current254()&&active("coach"));
    goals=dailyGoals259(history);
    renderGoals259(el("goals259"),goals);
    el("goals259").hidden=false;
    el("review259").hidden=!goals.reviewsToday;
    midnight259=setTimeout(refreshDaily254,new Date().setHours(24,0,1,0)-Date.now());
  }
  el("start84").disabled=true;
  try{
    const bank=dailyBank264(await puzzles());
    if(ticket!==serial)return;
    const plan=build(bank,goals?.weeklyTopic,goals?.supportTopic);
    const pending=plan.ids.filter(id=>!plan.done.includes(id)).map(id=>bank.find(r=>r[0]===id));
    const retry=recallQueue().find(c=>c.fen===plan.retry);
    const n=pending.length+Number(!!retry);
    el("day84").textContent="Today’s training · "+plan.done.length+" / 5 puzzles"+
      (n?" · ~"+(pending.length+3*Number(!!retry))+" min":" · Training complete ✓");
    el("goalTitle84").textContent=plan.topic;
    progress256(plan);
    focus258=plan.focus||plan.ranked[0]?.topic||"";
    if(el("recall258"))el("recall258").hidden=!current254();
    el("dailyMeter254").value=plan.done.length;
    el("tomorrow254").textContent=plan.upcoming?"Next focus from Game Review · "+plan.upcoming:"";
    el("why84").textContent=n?plan.why:"Come back tomorrow for a fresh set, or continue your lessons.";
    const list=el("session84");list.replaceChildren();
    for(const [motif,ids] of [[plan.first,plan.ids.slice(0,plan.share)],[plan.secondary,plan.ids.slice(plan.share)]]){
      add(list,"li",ids.filter(id=>plan.done.includes(id)).length+" / "+ids.length+" "+names[motif]);
    }
    if(plan.retry)add(list,"li",retry?"Replay your game · "+retry.theme:"Game position no longer due");
    const replay=el("replay254");
    replay.hidden=!retry;
    replay.onclick=()=>{if(retry&&current254())openDrill(retry)};
    const finish=()=>retry?openDrill(retry):page("coach");
    btn("start84",pending.length?(plan.done.length?"Resume training":"Start training"):retry?"Retry my position":"Next lesson",
      ()=>{
        if(!current254())return;
        if(plan.day!==calendarDay())return workout();
        if(!pending.length)return retry?finish():guide().open();
        track254(plan);
        startPlan84(pending,id=>{
          if(plan.ids.includes(id)&&!plan.done.includes(id))plan.done.push(id);
          track254(plan,id,true);
        },finish,"Today’s training · "+plan.topic,id=>track254(plan,id,false));
      });
  }catch{
    el("goalTitle84").textContent="Training set unavailable";
    el("why84").textContent="Reconnect and try again.";btn("start84","Retry",workout);
  }finally{if(ticket===serial)el("start84").disabled=false;}
}
el("review259").onclick=()=>{if(current254())page("journal84")};
el("findGames84").onclick=()=>page("journal84");
el("records84").onclick=()=>{el("trends84").open=true;page("journal84");};
window.addEventListener("visit",({detail})=>{
  leave();
  if(detail==="coach")workout();
  if(detail==="rush" && !el("rushStart").onclick){
    import("./rush.js?v=185").then(()=>{
      el("rushStart").disabled=false;
    }).catch(()=>{el("rushStatus").textContent="Academy Tactics Trial unavailable. Reconnect and reopen this page.";});
  }
  if(detail==="home")home();else clearTimeout(midnight351);
  if(detail==="journal84")import("./journal84.js?v=123").then(m=>m.show()).catch(()=>{
    el("journalStatus84").textContent="Game history unavailable. Reconnect and try again.";
  });
});
document.addEventListener("visibilitychange",()=>{
  if(!document.hidden&&active("coach"))workout();
  if(!document.hidden&&current254()&&active("home"))home();
});
