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
// Reconstruct from four completed local weeks, within the synced 36-day
// window. Never add missed work to the following week's quota.
function advance(previous,w,established=false){
 const [review,practice,skill]=previous||[];
 const solve=skill?.limit?previous[3]:skill;
 const carry=goal=>goal&&!goal.met(w);
 const reviews=!review?3:carry(review)?review.target:
   Math.min(7,Math.max(w.n,review.target+Number(established)));
 const days=!practice?2:carry(practice)?practice.target:Math.min(7,Math.max(w.days,practice.target+1));
 function note(goal,target){
  if(!goal)return "";
  return carry(goal)?"Carried over":target>goal.target?"Raised from "+goal.target:"Maintained";
 }
 const goals=[
  {target:reviews,note:note(review,reviews),text:"Review "+reviews+" different games.",done:w=>Math.min(w.n,reviews)+" / "+reviews,met:w=>w.n>=reviews},
  {target:days,note:note(practice,days),text:"Attempt daily puzzles on "+days+" days.",done:w=>Math.min(w.days,days)+" / "+days,met:w=>w.days>=days}
 ];
 const pending=skill?.limit&&carry(skill);
 const topic=pending?skill.topic:w.topics[0];
 if(pending||(topic&&w.counts.get(topic)>=2&&w.n>=3)){
  const same=skill?.topic===topic;
  const baseline=pending?skill.limit:Math.ceil(100*w.counts.get(topic)/w.n);
  const limit=pending?skill.limit:Math.max(1,Math.min(baseline-10,same?skill.limit-5:100));
  const reason=pending?"Carried over":!same?"New focus":limit<skill.limit?"Tighter than "+skill.limit+"%":"Maintained";
  goals.push({topic,limit,note:reason,text:labels[topic][0]+" · Aim for this mistake in at most "+limit+"% of reviewed games. "+labels[topic][1],
    done:w=>w.n<reviews?"Needs "+reviews+" reviews":ratio(w.counts.get(topic)||0,w.n),
    met:w=>w.n>=reviews&&100*(w.counts.get(topic)||0)<=w.n*limit});
 }
 // Keep an unfinished accuracy goal alongside a newly detected weakness.
 if(goals.length===2||carry(solve)){
  const strong=w.tries>=5&&w.clean/w.tries>=.8;
  const target=solve?Math.min(5,solve.target+Number(strong&&!carry(solve))):3;
  goals.push({target,note:note(solve,target),text:"Solve "+target+" daily puzzles on the first try."+(topic&&goals.length===2?" "+labels[topic][1]:""),
   done:w=>Math.min(target,w.clean)+" / "+target,met:w=>w.clean>=target});
 }
 for(const g of goals)if(g.note)g.text=g.note+" · "+g.text;
 return goals;
}
function targets(games,trials,start,through){
 let active=advance(null,{topics:[],tries:0}),started=false;
 for(let i=4;i>0;i--){
  const first=start-7*i,w=period(games,trials,first,Math.min(first+6,through));
  if(!started&&!w.n&&!w.tries)continue;
  active=advance(active,w,started);
  started=true;
 }
 return active;
}
export function weeklyReport(history={},today=calendarDay(),offset=0){
 return compute(history,today,offset).report;
}
function compute(history,today,offset){
 const start=monday(today)-7*offset,end=Math.min(today,start+6);
 const {games,trials}=events262(history);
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
 const active=targets(games,trials,start,end);
 const goals=targets(games,trials,start+7,end).map(g=>g.text);
 const progress=active[0].note?active.map(g=>({text:g.text,status:g.met(current)?"Met":g.done(current)})):[];
 const headline=current.n?count(current.n,"review")+" · "+(current.topics.length?"Focus on "+labels[current.topics[0]][0].toLowerCase():"No flagged mistakes"):
   current.tries?count(current.tries,"puzzle attempt")+" · Review a game":"Your first review will start this report";
 return {active,report:{start,end,current,prior,headline,improvements,weaknesses,goals,progress,
  dates:range(start,end),previous:range(start-7,start-1),next:range(start+7,start+13)}};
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
  put(content,"small",(offset?"":"Preview updates through Sunday. ")+"Unfinished goals carry over without adding missed work. Counts restart Monday. Goals use up to four recent weeks. Strong first tries (at least 80% across five or more attempts) can raise your solve target.");
  put(content,"small","Each game counts once per theme, by first review date. Practice days and first tries cover daily plan puzzles. A lower mistake rate can also reflect different positions.");
  if((history.weeks257?.length||0)>=480)put(content,"small","Recent history is limited to 500 reviews.");
 }
 picker.onchange=show;
 show();
}

// Use the previous report's targets for the entire week. A day earns credit
// from the same deduplicated events as the report, including offline restores.
export function dailyGoals259(history={},today=calendarDay()){
 const {active:goals,report:{start,current:w}}=compute(history,today,0);
 const left=start+7-today;
 const rows=[],starter=!goals[0].note;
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
 const solve=skill.limit?goals[3]:skill;
 const solves=solve?pace(solve.target,w.clean):0;
 const cleanToday=Math.min(solves,Math.max(0,5-w.attemptsToday));
 const weeklyTopic=skill.limit&&!skill.met(w)?skill.topic:null;
 function row(goal,label,value,action){
  const met=goal.met(w);
  rows.push({label,note:goal.note,met,value,target:goal.target,goal:goal.text,
    status:value+" / "+goal.target,action:met?"Goal met":action});
 }
 const rest=left===1?"Week ends today":"On pace today";
 row(review,"Games reviewed",w.n,due?"Review "+count(reviewsToday,"new game")+" today.":rest);
 const behind=practice.target-w.days>left-Number(!!w.attemptsToday);
 row(practice,"Practice days",w.days,(w.attemptsToday?"Today counted.":practiceToday?"Try a daily puzzle today.":rest)+
   (behind?" Too few days left to meet this goal.":""));
 if(skill.limit){
  const met=skill.met(w);
  rows.push({note:skill.note,label:labels[skill.topic][0]+" ≤ "+skill.limit+"%",met,goal:skill.text,
   status:w.n?flags+"/"+w.n+" ("+(100*flags/w.n).toFixed(1)+"%)":"No reviews yet",
   action:met?"Goal met":(w.n<review.target?"Need "+count(review.target-w.n,"more review")+". ":
    !reviewsToday?"Keep practicing. ":"Review "+count(reviewsToday,"more game")+" today. ")+labels[skill.topic][1]});
 }
 if(solve){
  row(solve,"First-try solves",w.clean,cleanToday?"Solve "+count(cleanToday,"daily puzzle")+" on your first try today.":
    solves?(left===1?"No first tries left this week.":"Try again with tomorrow’s set."):rest);
 }
 return {dates:range(start,start+6),starter,rows,weeklyTopic,reviewsToday,practiceToday,cleanToday};
}
export function renderGoals259(root,plan){
 root.replaceChildren();
 const met=plan.rows.filter(r=>r.met).length;
 put(root,"h4","This week · "+met+" of "+plan.rows.length+" goals met");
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
  if(r.note)put(item,"small",r.note,"reason261");
  put(item,"span",r.action);
 }
}

function events262(history){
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
 return {games,trials};
}

// Assign each weekly result to its closing Sunday. Use calendar-day numbers
// throughout so a daylight-saving change cannot shift the month boundary.
const monthFormat=new Intl.DateTimeFormat("en-US",{month:"long",year:"numeric",timeZone:"UTC"});
export function monthlyReport(history={},today=calendarDay(),offset=0){
 const date=new Date(today*dayMs);
 const first=i=>Date.UTC(date.getUTCFullYear(),date.getUTCMonth()-offset+i,1)/dayMs;
 const start=first(0),end=Math.min(today,first(1)-1);
 const {games,trials}=events262(history);
 const w=period(games,trials,start,end);
 const recurring=w.topics.filter(t=>w.counts.get(t)>=2);
 const mistakes=recurring.map(t=>labels[t][0]+" · "+ratio(w.counts.get(t),w.n)+" reviewed games. "+labels[t][1]);
 const weeks=[];
 let met=0,total=0;
 for(let sun=monday(start)+6;sun<=end;sun+=7){
  const stats=period(games,trials,sun-6,sun);
  const goals=targets(games,trials,sun-6,sun);
  if(!stats.n&&!stats.tries&&!goals[0].note)continue;
  const completed=goals.filter(g=>g.met(stats)).map(g=>g.text);
  met+=completed.length;total+=goals.length;
  weeks.push({dates:range(sun-6,sun),completed,total:goals.length});
 }
 const live=offset===0&&monday(end)+6>end?dailyGoals259(history,today).rows.filter(r=>r.met).map(r=>r.goal):[];
 const focus=recurring[0],other=recurring[1];
 const [reviews,practice,skill]=targets(games,trials,monday(end)+7,end);
 const theme=focus||skill.topic;
 const cue=theme?labels[theme][1]:"Before moving, check what your opponent threatens.";
 const drill=theme?labels[theme][0].toLowerCase():"checks and captures";
 const plan=[
  "Week 1 · Review "+count(reviews.target,"different game")+" and mark one critical position per game. "+cue,
  "Week 2 · Train "+drill+" on "+practice.target+" days in My Coach. "+
   (w.tries&&w.clean/w.tries<.5?"Pause and explain the reply before each move.":"Calculate the strongest reply before moving."),
  "Week 3 · Play slower games and apply "+(other?labels[other][0].toLowerCase():drill)+". "+(other?labels[other][1]:"Replay each missed position the next day without hints."),
  "Week 4 · "+(focus?"Check at least "+reviews.target+" fresh reviews. Aim for "+labels[focus][0].toLowerCase()+" flags below "+(100*w.counts.get(focus)/w.n).toFixed(1)+"%"+" of games.":skill.text)+" Compare your first tries with this month’s results."
 ];
 return {start,end,month:monthFormat.format(start*dayMs),next:monthFormat.format(first(1)*dayMs),
  n:w.n,days:w.days,clean:w.clean,tries:w.tries,met,total,weeks,mistakes,plan,live};
}
const pools262=["Bullet","Blitz","Rapid","Classical","Daily"];
export async function ratingGrowth262(report,request,valid){
 const {start,end}=report,seen=new Set(),changes=new Map();
 let cursor,trends;
 // Read rated games only on demand. The journal chart alone stops at 40
 // results per clock. Sum the signed changes across cursor pages instead.
 const since_day=new Date(start*dayMs-86400000).toISOString().slice(0,10);
 for(let page=0;page<10;page++){
  if(!valid())return [];
  const data=await request("academy_game_log",{mode:"rated",since_day,before_time:cursor?.stamp||null,before_id:cursor?.id||null});
  if(!valid())return [];
  if(!Array.isArray(data?.games))throw Error("History unavailable");
  if(!page)trends=data.trends;
  for(const g of data.games){
   if(!g.rated||seen.has(g.id))continue;
   if(!pools262.includes(g.pool))throw Error("Unknown clock");
   const day=calendarDay(new Date(g.stamp));
   if(!Number.isFinite(day)||!Number.isFinite(g.change)||!g.id)throw Error("Incomplete result");
   if(day<start)continue;
   seen.add(g.id);
   const row=changes.get(g.pool)||{delta:0,later:0,n:0};
   if(day>end)row.later+=g.change;
   else{row.delta+=g.change;row.n++}
   changes.set(g.pool,row);
  }
  if(!data.more)break;
  cursor=data.games.at(-1);
  if(!cursor||page===9)throw Error("Partial history");
 }
 const lines=[];
 for(const pool of pools262){
  const row=changes.get(pool);
  if(!row?.n)continue;
  const last=trends?.[pool]?.rating;
  const closing=last-row.later;
  const span=Number.isFinite(last)?(closing-row.delta)+" → "+closing+" · ":"";
  lines.push(pool+" · "+span+(row.delta>0?"+":"")+row.delta+" Elo · "+count(row.n,"rated game"));
 }
 return lines;
}
export function renderMonthly262(root,history,request,valid){
 const picker=root.querySelector("select"),body=root.querySelector(".month262");
 const today=calendarDay();
 let version=0;
 function show(){
  const month=monthlyReport(history,today,Number(picker.value));
  const ticket=++version;
  const current=()=>root.ontoggle===toggle&&root.open&&ticket===version&&valid();
  root.querySelector("small").textContent=month.month+" · "+count(month.n,"review")+" · "+count(month.days,"practice day");
  body.replaceChildren();
  if(!root.open||!valid())return;
  const heading=text=>put(body,"h4",text);
  function list(items){
   const ul=put(body,"ul","");
   for(const item of items)put(ul,"li",item);
  }
  put(body,"small",range(month.start,month.end)+" · "+month.clean+" of "+month.tries+" puzzles solved on the first try");
  heading("Rating growth");
  const rating=put(body,"div","Loading rated results…");
  heading("Recurring mistakes");
  if(month.mistakes.length)list(month.mistakes);
  else put(body,"p",month.n?"No theme appeared in two different reviews.":"Review finished games to find repeated mistakes.");
  heading("Goals completed"+(month.total?" · "+month.met+" of "+month.total:""));
  put(body,"small",month.total?"Weeks ending this month, counted on Sunday.":"No finished training weeks recorded for this month.");
  for(const week of month.weeks){
   const block=put(body,"details","");
   put(block,"summary",week.dates+" · "+week.completed.length+" of "+week.total+" met");
   for(const goal of week.completed)put(block,"p",goal);
   if(!week.completed.length)put(block,"p","No goals met this week.");
  }
  if(month.live.length){
   put(body,"strong","Met so far this week · Counted on Sunday");
   list(month.live);
  }
  heading("Training plan · "+month.next);
  list(month.plan);
  put(body,"small","Based on available synced activity. Older months may be incomplete. Up to 500 reviews and 540 puzzle attempts are retained for coaching.");
  ratingGrowth262(month,request,current).then(lines=>{
   if(!current())return;
   rating.replaceChildren();
   for(const line of lines)put(rating,"p",line);
   if(!lines.length)rating.textContent="No rated games recorded this month.";
  }).catch(e=>{
   if(current())rating.textContent=e.message==="Partial history"?"Too many rated games for a complete comparison.":"Ratings unavailable. Reopen this report when connected.";
  });
 }
 function toggle(){show()}
 picker.onchange=show;
 root.ontoggle=toggle;
 show();
}
