// Private, on-device reports. Dates are calendar days, not elapsed 24-hour windows.
import {calendarDay} from "./daily254.mjs";
const dayMs=86400000;
export const monday=day=>day-((day+3)%7+7)%7;
const labels={
 "Improve the position":["Positional play","Before a quiet move, name your least active piece and one way to improve it."],
 "Knight fork":["Knight forks","Check both knights’ landing squares for double attacks."],
 "Prevent checkmate":["Mate prevention","List the opponent’s checks and count your king’s escape squares."],
 "Missed checkmate":["Missed mates","Test every check against captures, blocks and king escapes."],
 "Promotion":["Promotion","Count both pawn races and check the king’s route."],
 "Find the capture":["Missed captures","List captures and calculate the strongest recapture."],
 "Find a forcing check":["Missed checks","Compare each check with the opponent’s strongest defense."],
 "Endgame technique":["Endgames","Compare king activity and passed pawns before exchanging."]
};
const pct=(n,d)=>Math.round(100*n/d)+"%";
const ratio=(n,d)=>n+"/"+d+" ("+pct(n,d)+")";
const count=(n,word)=>n+" "+word+(n===1?"":"s");
const dates=new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",timeZone:"UTC"});
const range=(start,end)=>dates.format(start*dayMs)+" – "+dates.format(end*dayMs);
function period(games,trials,start,end){
 const within=d=>d>=start&&d<=end;
 const reviews=games.filter(g=>within(g.day)),attempts=trials.filter(t=>within(t.day));
 const counts=new Map();
 for(const g of reviews)for(const t of new Set(g.themes)){
  if(Object.hasOwn(labels,t))counts.set(t,(counts.get(t)||0)+1);
 }
 const topics=[...counts.keys()].sort((a,b)=>counts.get(b)-counts.get(a)||a.localeCompare(b));
 return {reviewsToday:reviews.filter(g=>g.day===end).length,
  attemptsToday:attempts.filter(t=>t.day===end).length,
  n:reviews.length,topics,counts,days:new Set(attempts.map(t=>t.day)).size,
  tries:attempts.length,clean:attempts.filter(t=>t.ok).length};
}
function goalsFor(week){
 const reviews=Math.min(7,Math.max(3,week.n));
 const days=Math.min(7,Math.max(2,week.days+1));
 const topic=week.topics[0];
 const goals=[
  {target:reviews,text:"Review "+reviews+" different games.",done:w=>Math.min(w.n,reviews)+" / "+reviews,met:w=>w.n>=reviews},
  {target:days,text:"Attempt daily puzzles on "+days+" days.",done:w=>Math.min(w.days,days)+" / "+days,met:w=>w.days>=days}
 ];
 if(topic&&week.counts.get(topic)>=2&&week.n>=3){
  const limit=Math.max(1,Math.ceil(100*week.counts.get(topic)/week.n)-10);
  goals.push({topic,limit,text:labels[topic][0]+" · Aim for this mistake in at most "+limit+"% of reviewed games. "+labels[topic][1],
    done:w=>w.n<reviews?"Needs "+reviews+" reviews":ratio(w.counts.get(topic)||0,w.n),
    met:w=>w.n>=reviews&&100*(w.counts.get(topic)||0)<=w.n*limit});
 }else{
  const target=week.tries>=5?Math.min(5,Math.floor(5*week.clean/week.tries)+1):3;
  goals.push({target,text:"Solve "+target+" daily puzzles on the first try."+(topic?" "+labels[topic][1]:""),
   done:w=>Math.min(target,w.clean)+" / "+target,met:w=>w.clean>=target});
 }
 return goals;
}
export function weeklyReport(history={},today=calendarDay(),offset=0){
 const start=monday(today)-7*offset,end=Math.min(today,start+6);
 const distinct=new Map();
 for(const g of [...(history.weeks257||[]),...(history.games||[])]){
  const at=g.first??g.at;
  // Older history seeds stored a UTC day with a small ordering suffix.
  const day=at%dayMs<150?Math.floor(at/dayMs):calendarDay(new Date(at));
  if(Number.isInteger(day)&&Array.isArray(g.themes))distinct.set(g.id,{day,themes:g.themes});
 }
 const games=[...distinct.values()];
 const byPuzzle=new Map();
 for(const t of history.trials||[]){
  const key=t.day+"-"+t.id;
  if(!byPuzzle.has(key)||byPuzzle.get(key).at>t.at)byPuzzle.set(key,t);
 }
 const trials=[...byPuzzle.values()];
 const current=period(games,trials,start,end),prior=period(games,trials,start-7,start-1);
 const improvements=[],weaknesses=[];
 const enough=current.n>=3&&prior.n>=3;
 if(enough){
  for(const t of prior.topics){
   const a=prior.counts.get(t),b=current.counts.get(t)||0;
   if(a>=2&&a*current.n>b*prior.n)
    improvements.push(labels[t][0]+" appeared less often. "+ratio(a,prior.n)+" → "+ratio(b,current.n)+" reviewed games.");
  }
 }
 const comparable=current.tries>=5&&prior.tries>=5;
 if(comparable&&current.clean*prior.tries>prior.clean*current.tries)
  improvements.push("First-try puzzle solves rose from "+ratio(prior.clean,prior.tries)+" to "+ratio(current.clean,current.tries)+".");
 if(!improvements.length)improvements.push(enough?"No recurring mistake showed a lower rate in these reviews.":"Review at least three different games in each week to compare mistake rates.");
 for(const t of current.topics.slice(0,3)){
  const a=prior.counts.get(t)||0,b=current.counts.get(t);
  const trend=enough?(b*prior.n>a*current.n?"More frequent":b*prior.n===a*current.n?"Unchanged":"Less frequent"):"";
  weaknesses.push(labels[t][0]+" · "+b+" of "+count(current.n,"review")+(trend?" · "+trend:b===1?" · Single occurrence":""));
 }
 if(!weaknesses.length)weaknesses.push(current.n?"No flagged mistakes in these reviews. Keep checking against new opponents.":"Review a finished game to identify a focus.");
 const goals=goalsFor(current).map(g=>g.text);
 const progress=prior.n||prior.tries?goalsFor(prior).map(g=>({text:g.text,status:g.met(current)?"Met":g.done(current)})):[];
 const headline=current.n?count(current.n,"review")+" · "+(current.topics.length?"Focus on "+labels[current.topics[0]][0].toLowerCase():"No flagged mistakes"):
   current.tries?count(current.tries,"puzzle attempt")+" · Review a game":"Your first review will start this report";
 return {start,end,current,prior,headline,improvements,weaknesses,goals,progress,
  dates:range(start,end),previous:range(start-7,start-1),next:range(start+7,start+13)};
}

function put(parent,tag,text,cls){
 const el=document.createElement(tag);
 if(cls)el.className=cls;
 el.textContent=text;parent.append(el);return el;
}
export function renderWeekly(root,history,today=calendarDay()){
 const picker=root.querySelector("select"),content=root.querySelector(".body257");
 const selected=picker.value;
 const week=monday(today);
 if(picker.dataset.week!==String(week)){
  picker.replaceChildren();picker.dataset.week=String(week);
  for(let i=0;i<4;i++){
   const start=week-i*7;
   put(picker,"option",i===0?"This week":i===1?"Last week":range(start,start+6)).value=String(i);
  }
  picker.value=selected||"0";
 }
 function show(){
  const offset=Number(picker.value);
  const report=weeklyReport(history,today,offset);
  const {current,prior}=report;
  root.querySelector(".headline257").textContent=report.dates+" · "+report.headline;
  content.replaceChildren();
  put(content,"small",(offset?"Completed week":"Week so far")+" compared with "+report.previous+" · Local time");
  const stats=put(content,"div","","stats257");
  function stat(label,value,earlier){
   const group=put(stats,"div","");
   put(group,"small",label);put(group,"strong",String(value));put(group,"small","Prior week · "+earlier);
  }
  const solves=w=>w.tries?w.clean+"/"+w.tries:"—";
  stat("Games reviewed",current.n,prior.n);
  stat("Practice days",current.days,prior.days);
  stat("First-try solves",solves(current),solves(prior));
  function section(title,items,numbered=false){
   const block=put(content,"section","");
   put(block,"h4",title);
   const list=put(block,numbered?"ol":"ul","");
   for(const item of items)put(list,"li",item);
  }
  section("Improvements",report.improvements);
  section("Remaining weaknesses",report.weaknesses);
  if(report.progress.length){
   const progress=put(content,"details","");
   const met=report.progress.filter(g=>g.status==="Met").length;
   put(progress,"summary","Goals from last week · "+met+" of "+report.progress.length+" met");
   for(const goal of report.progress){
    const p=put(progress,"p","");
    put(p,"strong",goal.status+" · ");p.append(goal.text);
   }
  }
  section("Next week’s goals · "+report.next,report.goals,true);
  put(content,"small","Each game counts once per theme, by first review date. Practice days and first tries cover daily plan puzzles. A lower mistake rate can also reflect different positions.");
  if((history.weeks257?.length||0)>=480)put(content,"small","Recent history is limited to 500 reviews.");
 }
 picker.onchange=show;
 show();
}

// Use the previous report's targets for the entire week. A day earns credit
// from the same deduplicated events as the report, including offline restores.
export function dailyGoals259(history={},today=calendarDay()){
 const {start,current:w,prior}=weeklyReport(history,today);
 const goals=goalsFor(prior),left=start+7-today;
 const rows=[],starter=!prior.n&&!prior.tries;
 const pace=(target,total)=>{
  // Spread sessions from Monday, catching up after a missed day.
  const scheduled=Math.ceil(target*(8-left)/7);
  return Math.max(0,Math.max(scheduled,target-left+1)-total);
 };
 const review=goals[0],practice=goals[1],skill=goals[2];
 const flags=w.counts.get(skill.topic)||0;
 const required=skill.limit?Math.max(review.target,Math.ceil(100*flags/skill.limit)):review.target;
 const due=pace(review.target,w.n);
 const extra=required>review.target?Math.max(0,Math.ceil((required-w.n+w.reviewsToday)/left)-w.reviewsToday):0;
 const reviewsToday=Math.max(due,Math.min(3,extra));
 const practiceToday=!w.attemptsToday&&pace(practice.target,w.days)>0;
 const solves=skill.limit?0:pace(skill.target,w.clean);
 const cleanToday=Math.min(solves,Math.max(0,5-w.attemptsToday));
 const weeklyTopic=skill.limit&&!skill.met(w)?skill.topic:null;
 function row(goal,label,value,action){
  const met=goal.met(w);
  rows.push({label,met,value,target:goal.target,goal:goal.text,
    status:value+" / "+goal.target,action:met?"Goal met":action});
 }
 const rest=left===1?"Week ends today":"On pace today";
 row(review,"Games reviewed",w.n,due?"Review "+count(reviewsToday,"new game")+" today.":rest);
 const behind=practice.target-w.days>left-Number(!!w.attemptsToday);
 row(practice,"Practice days",w.days,(w.attemptsToday?"Today counted.":practiceToday?"Try a daily puzzle today.":rest)+
   (behind?" Too few days left to meet this goal.":""));
 if(skill.limit){
  const met=skill.met(w);
  rows.push({label:labels[skill.topic][0]+" ≤ "+skill.limit+"%",met,goal:skill.text,
   status:w.n?flags+"/"+w.n+" ("+(100*flags/w.n).toFixed(1)+"%)":"No reviews yet",
   action:met?"Goal met":(w.n<review.target?"Need "+count(review.target-w.n,"more review")+". ":
    !reviewsToday?"Keep practicing. ":"Review "+count(reviewsToday,"more game")+" today. ")+labels[skill.topic][1]});
 }else{
  row(skill,"First-try solves",w.clean,cleanToday?"Solve "+count(cleanToday,"daily puzzle")+" on your first try today.":
    solves?(left===1?"No first tries left this week.":"Try again with tomorrow’s set."):rest);
 }
 return {dates:range(start,start+6),starter,rows,weeklyTopic,reviewsToday,practiceToday,cleanToday};
}
export function renderGoals259(root,plan){
 root.replaceChildren();
 const met=plan.rows.filter(r=>r.met).length;
 put(root,"h4","This week · "+met+" of 3 goals met");
 put(root,"small",plan.dates+(plan.starter?" · Starter goals":" · From last week’s report"));
 const grid=put(root,"div","","grid259");
 for(const r of plan.rows){
  const item=put(grid,"div","");
  put(item,"strong",r.label+" · "+r.status);
  if(r.target){
   const bar=put(item,"progress","");
   bar.max=r.target;bar.value=Math.min(r.value,r.target);
   bar.setAttribute("aria-label",r.label);
  }
  put(item,"span",r.action);
 }
}
