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
export function explanation(focus,rating){
 const {topic,count,total}=focus;
 const cue=rating<800?"Say your opponent’s threat out loud.":rating<1200?"Predict one reply before moving.":
  rating<1600?"Compare two candidates and their replies.":rating<2000?"Calculate the best defense against each candidate.":"Evaluate the resulting positions before checking the solution.";
 return (count>1?"Recurring mistake":"First signal")+" · "+count+" of "+total+" reviewed "+(total===1?"game":"games")+". "+themes[topic][1]+" "+cue;
}
export function selectDaily({bank,history,day,rating,defaultTopic,defaultWhy,primary,secondary,queue,saved}){
 const ranked=rankMistakes(history.games),focus=ranked[0];
 const puzzleMap=new Map(bank.map(row=>[row[0],row]));
 const usable=ids=>Array.isArray(ids)&&ids.length===5&&new Set(ids).size===5&&ids.every(id=>puzzleMap.has(id));
 const remote=history.workout?.day===day&&usable(history.workout.ids)?history.workout:null;
 const local=saved?.key==="daily254-"+day&&usable(saved.ids)?saved:null;
 const started=local?.started||local?.done.length;
 const resume=remote|| (started?local:null);
 const topic=resume?resume.focus||local?.topic||"Daily practice":focus?.topic||defaultTopic;
 const evidence=ranked.find(r=>r.topic===topic);
 const why=evidence?explanation(evidence,rating):resume?"Finish the set you started today. New reviews inform tomorrow’s set.":defaultWhy;
 let first=themes[topic]?.[0]||primary;
 let second=ranked.map(r=>themes[r.topic][0]).find(m=>m!==first) || (secondary===first?(first==="fork"?"pin":"fork"):secondary);
 const ids=resume?[...resume.ids]:[];
 if(resume){
  first=puzzleMap.get(ids[0])[4];second=puzzleMap.get(ids[3])[4];
 }else{
  for(const [motif,n] of [[first,3],[second,2]]){
   const pool=bank.filter(r=>r[4]===motif).sort((a,b)=>Math.abs(a[3]-rating)-Math.abs(b[3]-rating)).slice(0,24);
   if(pool.length<n)throw Error("Missing daily puzzle theme");
   for(let i=0;i<n;i++)ids.push(pool[(day*5+i)%pool.length][0]);
  }
 }
 const solved=new Set([...(local?.done||[]),...(remote?.done||[])]);
 const retry=queue.find(c=>c.theme===topic)||queue.find(c=>c.lost)||queue[0];
 const prior=local?.retry && (resume||local.topic===topic)?local.retry:null;
 return {day,key:"daily254-"+day,ids,done:ids.filter(id=>solved.has(id)),first,secondary:second,
  topic,focus:resume?resume.focus:evidence?.topic||null,why,started:!!resume,start:resume?.start,
  retry:prior||retry?.fen,upcoming:resume&&focus&&focus.topic!==topic?focus.topic:null};
}
