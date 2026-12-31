import {drills264} from "./drills264.mjs";

// Calendar dates follow the player's device, even across daylight saving changes.
export function calendarDay(date=new Date()){
 return Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000;
}
const themes={
 "Prevent checkmate":["preventMate","Before you move, look for the other side’s mating checks. Count your escape squares."],
 "Missed checkmate":["mateIn1","Try each check. Can the king move, the attacker be captured or the check be blocked?"],
 "Knight fork":["knightFork","Look for a knight square that attacks two valuable pieces at once."],
 "Promotion":["promotion","Compare your promotion choices and check the strongest reply."],
 "Find the capture":["capture","List the captures on both sides. Check the strongest recapture before choosing."],
 "Find a forcing check":["forcingCheck","List the checks first. Predict the strongest reply before choosing one."],
 "Endgame technique":["endgame","Compare king activity and passed pawns before exchanging pieces."],
 "Improve the position":["quietMove","Find a quiet move that improves a piece or creates a threat."]
};
export const topicMotifs264=Object.freeze({
 ...Object.fromEntries(Object.entries(themes).map(([topic,[motif]])=>[topic,motif])),
 "Protect your pieces":"pieceSafety","Piece safety":"pieceSafety","King safety":"preventMate",
 Endgames:"endgame",Tactics:"fork",Openings:"openingTactic"
});
export const motifNames264=Object.freeze({
 preventMate:"stopping mate",knightFork:"knight forks",promotion:"promotions",
 capture:"captures",forcingCheck:"forcing checks",endgame:"endgames",quietMove:"quiet moves",
 pieceSafety:"saving attacked pieces",openingTactic:"opening tactics",mateIn1:"mates in one"
});
// Keep the base bank available so an in-progress workout from a previous
// release can still finish with exactly its five original IDs.
export const dailyBank264=bank=>bank.concat(drills264);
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
// Home can show the same plan as My coach without loading the puzzle bank.
export function dailyState351({history={},day,saved,weeklyTopic,defaultTopic,available=()=>true}){
 const ranked=trends256(history.games||[]),focus=Object.hasOwn(themes,weeklyTopic)?{topic:weeklyTopic}:ranked[0];
 const usable=ids=>Array.isArray(ids)&&ids.length===5&&new Set(ids).size===5&&ids.every(id=>typeof id==="string"&&id.length>0&&available(id));
 const remote=history.workout?.day===day&&usable(history.workout.ids)?history.workout:null;
 const local=saved?.key==="daily254-"+day&&usable(saved.ids)?saved:null;
 const resume=remote||(local?.started||local?.done?.length?local:null);
 // A second device may have started a different set before syncing.
 const same=resume&&local&&resume.ids.every((id,i)=>id===local.ids[i]);
 const requested=resume?resume.focus||(same&&local.topic)||"Daily practice":focus?.topic||defaultTopic;
 const solved=new Set();
 for(const plan of [local,remote]){
  if(Array.isArray(plan?.done))for(const id of plan.done)if(resume?.ids.includes(id))solved.add(id);
 }
 return {ranked,focus,local,resume,requested,solved};
}
export function selectDaily({bank,history,day,rating,defaultTopic,defaultWhy,primary,secondary,queue=[],saved,weeklyTopic,supportTopic}){
 const puzzleMap=new Map(bank.map(row=>[row[0],row]));
 const {ranked,focus,local,resume,requested,solved}=dailyState351({history,day,saved,weeklyTopic,defaultTopic,available:id=>puzzleMap.has(id)});
 const priorMotif=resume&&puzzleMap.get(resume.ids[0])[4];
 // A pre-upgrade attacking set must never be advertised as defensive practice.
 const legacy=resume&&Object.hasOwn(topicMotifs264,requested)&&priorMotif!==topicMotifs264[requested];
 const topic=legacy?"Saved practice":requested;
 const evidence=ranked.find(r=>r.topic===topic);
 const why=topic===weeklyTopic&&themes[topic]?"Weekly focus · "+themes[topic][1]:evidence?explanation(evidence,rating):resume?"Finish the set you started today. New reviews inform tomorrow’s set.":defaultWhy;
 let first=Object.hasOwn(topicMotifs264,topic)?topicMotifs264[topic]:primary;
 let second=ranked.map(r=>themes[r.topic][0]).find(m=>m!==first) || (secondary===first?(first==="fork"?"pin":"fork"):secondary);
 const support=themes[supportTopic]?.[0];
 if(support&&support!==first)second=support;
 let share=allocation256(evidence);
 const ids=resume?[...resume.ids]:[];
 if(resume){
  first=puzzleMap.get(ids[0])[4];second=puzzleMap.get(ids[4])[4];
  share=ids.filter(id=>puzzleMap.get(id)[4]===first).length;
 }else{
  const seen=new Set((history.trials||[]).filter(t=>t.day>=day-14).map(t=>t.id));
  for(const id of history.workout?.ids||[])seen.add(id);
  for(const [motif,n] of [[first,share],[second,5-share]]){
   const target=Math.max(100,rating+difficulty256(history,puzzleMap,motif,day).adjustment);
   const distance=r=>Math.abs(r[3]-target);
   const rows=bank.filter(r=>r[4]===motif).sort((a,b)=>distance(a)-distance(b));
   // Rotate among near-level options. Widen only enough to fill a sparse band.
   if(rows.length<n)throw Error("Missing daily puzzle theme");
   const limit=Math.max(150,distance(rows[n-1]));
   const pool=rows.filter(r=>distance(r)<=limit||(!seen.has(r[0])&&distance(r)<=300))
    .slice(0,24);
   const priority=r=>(seen.has(r[0])?2:0)+(distance(r)>limit?1:0);
   const rotated=[];
   for(const rank of [0,1,2]){
    const band=pool.filter(r=>priority(r)===rank);
    if(!band.length)continue;
    const offset=((day%band.length)+band.length)%band.length;
    rotated.push(...band.slice(offset),...band.slice(0,offset));
   }
   for(const row of rotated.slice(0,n))ids.push(row[0]);
  }
 }
 const retry=queue.find(c=>c.theme===topic)||(!themes[topic]&&!legacy&&(queue.find(c=>c.lost)||queue[0]));
 const prior=local?.topic===topic&&queue.some(c=>c.fen===local.retry&&c.theme===topic)?local.retry:null;
 const difficulty=difficulty256(history,puzzleMap,first,day);
 return {ranked,share,difficulty,nextTopic:focus?.topic,nextShare:allocation256(ranked.find(r=>r.topic===focus?.topic)),day,key:"daily254-"+day,ids,done:ids.filter(id=>solved.has(id)),first,secondary:second,
  topic,focus:resume?resume.focus:focus?.topic||null,why,started:!!resume,start:resume?.start,
  retry:prior||retry?.fen,upcoming:resume&&focus&&focus.topic!==topic?focus.topic:null};
}
