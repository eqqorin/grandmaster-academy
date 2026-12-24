// Calendar dates follow the player's device, even across daylight saving changes.
export function calendarDay(date=new Date()){
 return Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000;
}
const themes={
 "Prevent checkmate":["mateIn1","Before you move, look for the other side’s mating checks. Count your escape squares."],
 "Missed checkmate":["mateIn1","Try each check. Can the king move, the attacker be captured or the check be blocked?"],
 "Knight fork":["fork","Look for a knight square that attacks two valuable pieces at once."],
 "Promotion":["pawnEndgame","Count the moves to promotion and check whether the king can catch the pawn."],
 "Find the capture":["skewer","List the captures on both sides. Look through a valuable piece to the target behind it."],
 "Find a forcing check":["mateIn2","List the checks first. Predict the strongest reply before choosing one."],
 "Endgame technique":["rookEndgame","Compare king activity and passed pawns before exchanging pieces."],
 "Improve the position":["pin","Look for a pinned defender. Which of your pieces can put more pressure on it?"]
};
export function rankMistakes(games){
 const tally=new Map();
 for(const game of games.slice(0,20)){
  for(const topic of new Set(game.themes)){
   if(!Object.hasOwn(themes,topic))continue;
   const current=tally.get(topic)||{topic,count:0,latest:game.at,total:Math.min(20,games.length)};
   current.count++;current.latest=Math.max(current.latest,game.at);tally.set(topic,current);
  }
 }
 return [...tally.values()].sort((a,b)=>b.count-a.count||b.latest-a.latest||a.topic.localeCompare(b.topic));
}
// Count a theme once per reviewed game. Use equal, non-overlapping groups
// from the latest ten distinct reviews, keeping older themes for maintenance.
export function trends256(games){
 const sample=[...new Map([...games].sort((a,b)=>a.at-b.at).map(g=>[g.id,g])).values()]
   .sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id)).slice(0,20);
 const size=Math.min(5,Math.floor(sample.length/2));
 const ranked=rankMistakes(sample);
 for(const r of ranked){
  const count=group=>group.filter(g=>g.themes.includes(r.topic)).length;
  const recent=count(sample.slice(0,size)),before=count(sample.slice(size,2*size));
  const ready=size>=3&&r.count>=2;
  const change=ready?recent-before:0;
  // A lower frequency is evidence of improvement, not proof of mastery.
  const status=r.count<2?"First signal":!ready?"Building a baseline":
    !recent&&!before?"No recent flags":change<0?"Less frequent":change>0?"More frequent":"Steady";
  const weight=sample.length<6?r.count:
    (recent?10+recent*4+change*2+(r.count>=2?3:0):0)+r.count/20;
  Object.assign(r,{size,recent,before,ready,change,status,weight});
 }
 return ranked.sort((a,b)=>b.weight-a.weight||b.latest-a.latest||a.topic.localeCompare(b.topic));
}

export function difficulty256(history,bankMap,motif,day){
 const trials=(history.trials||[]).filter(t=>t.day<day&&t.day>=day-14&&bankMap.get(t.id)?.[4]===motif)
  .sort((a,b)=>b.at-a.at).slice(0,12);
 const clean=trials.filter(t=>t.ok).length,n=trials.length;
 const adjustment=n<5?0:clean/n>=.8?100:clean/n<.5?-100:0;
 return {clean,n,adjustment};
}
function allocation256(r){
 if(!r?.ready)return 3;
 if(!r.recent)return 1;
 return r.change<0?2:r.change>0?4:3;
}

export function explanation(focus,rating){
 const {topic,count,total}=focus;
 const cue=rating<800?"Say your opponent’s threat out loud.":rating<1200?"Predict one reply before moving.":
  rating<1600?"Compare two candidates and their replies.":rating<2000?"Calculate the best defense against each candidate.":"Evaluate the resulting positions before checking the solution.";
 return (count>1?"Recurring mistake":"First signal")+" · "+count+" of "+total+" reviewed "+(total===1?"game":"games")+". "+themes[topic][1]+" "+cue;
}
export function selectDaily({bank,history,day,rating,defaultTopic,defaultWhy,primary,secondary,queue,saved,weeklyTopic,supportTopic}){
 const ranked=trends256(history.games),focus=Object.hasOwn(themes,weeklyTopic)?{topic:weeklyTopic}:ranked[0];
 const puzzleMap=new Map(bank.map(row=>[row[0],row]));
 const usable=ids=>Array.isArray(ids)&&ids.length===5&&new Set(ids).size===5&&ids.every(id=>puzzleMap.has(id));
 const remote=history.workout?.day===day&&usable(history.workout.ids)?history.workout:null;
 const local=saved?.key==="daily254-"+day&&usable(saved.ids)?saved:null;
 const started=local?.started||local?.done.length;
 const resume=remote|| (started?local:null);
 const topic=resume?resume.focus||local?.topic||"Daily practice":focus?.topic||defaultTopic;
 const evidence=ranked.find(r=>r.topic===topic);
 const why=topic===weeklyTopic?"Weekly focus · "+themes[topic][1]:evidence?explanation(evidence,rating):resume?"Finish the set you started today. New reviews inform tomorrow’s set.":defaultWhy;
 let first=themes[topic]?.[0]||primary;
 let second=ranked.map(r=>themes[r.topic][0]).find(m=>m!==first) || (secondary===first?(first==="fork"?"pin":"fork"):secondary);
 const support=themes[supportTopic]?.[0];
 if(support&&support!==first)second=support;
 let share=allocation256(evidence);
 const ids=resume?[...resume.ids]:[];
 if(resume){
  first=puzzleMap.get(ids[0])[4];second=puzzleMap.get(ids[4])[4];
  share=ids.filter(id=>puzzleMap.get(id)[4]===first).length;
 }else{
  for(const [motif,n] of [[first,share],[second,5-share]]){
   const target=Math.max(100,rating+difficulty256(history,puzzleMap,motif,day).adjustment);
   const pool=bank.filter(r=>r[4]===motif).sort((a,b)=>Math.abs(a[3]-target)-Math.abs(b[3]-target)).slice(0,24);
   if(pool.length<n)throw Error("Missing daily puzzle theme");
   for(let i=0;i<n;i++)ids.push(pool[(day*5+i)%pool.length][0]);
  }
 }
 const solved=new Set([...(local?.done||[]),...(remote?.done||[])]);
 const retry=queue.find(c=>c.theme===topic)||queue.find(c=>c.lost)||queue[0];
 const prior=local?.retry && (resume||local.topic===topic)?local.retry:null;
 const difficulty=difficulty256(history,puzzleMap,first,day);
 return {ranked,share,difficulty,nextTopic:focus?.topic,nextShare:allocation256(ranked.find(r=>r.topic===focus?.topic)),day,key:"daily254-"+day,ids,done:ids.filter(id=>solved.has(id)),first,secondary:second,
  topic,focus:resume?resume.focus:focus?.topic||null,why,started:!!resume,start:resume?.start,
  retry:prior||retry?.fen,upcoming:resume&&focus&&focus.topic!==topic?focus.topic:null};
}
