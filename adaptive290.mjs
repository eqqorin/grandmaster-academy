import {rankMistakes} from "./daily254.mjs";

const cues={
 "Prevent checkmate":"List the opponent’s checks and find a safe escape square.",
 "Missed checkmate":"Test each check against capture, escape and blocking defenses.",
 "Knight fork":"Mark the squares where a knight could attack two targets. Check both colors.",
 "Promotion":"Count the moves to promotion and check whether the king can intercept.",
 "Find the capture":"Compare captures in order of value and calculate each recapture.",
 "Find a forcing check":"Name every legal check and the strongest answer to each.",
 "Endgame technique":"Compare king activity and pawn races before trading.",
 "Improve the position":"Find the least active piece and choose a better square for it."
};

// The account clock starts at registration. Allow a full day before the
// first missed session, independent of the viewer's time zone.
export function adaptWeek(row,history=[],now=Date.now()){
 const next=row.done.indexOf(false),count=row.done.filter(Boolean).length;
 const tasks=row.tasks.map((t,i)=>row.done[i]&&row.finished?.[i]||t);
 if(next<0)return {tasks,next,missed:0,reason:"All seven days complete. Review another game to start a new plan."};
 const elapsed=Math.min(7,Math.max(0,Math.floor((now-Date.parse(row.started_at))/86400000)||0));
 const missed=row.done.slice(0,elapsed).filter(v=>!v).length;
 const games=[],seen=new Set();
 for(const g of Array.isArray(history)?history:[]){
  if(!g?.id||seen.has(g.id)||!Array.isArray(g.themes))continue;
  seen.add(g.id);games.push(g);if(games.length===10)break;
 }
 // A repeated pattern must still be present in the latest three reviews.
 const focus=rankMistakes(games).find(r=>r.count>=2&&games.slice(0,3).some(g=>g.themes.includes(r.topic)));
 const why=missed?missed+" missed "+(missed===1?"day":"days")+" · one short retry today.":
  count===6?"Final test · check your calculation without hints.":
  count>=3?"Compare two candidate moves before checking the engine.":
  count?"Add the opponent’s best reply to your practice.":"Start with the original decision.";
 const reason="Next up · Day "+(next+1)+" · "+why+(focus?" "+focus.topic+" appeared in "+focus.count+" of "+games.length+" recent reviews.":"");
 let remaining=0;
 tasks.forEach((base,i)=>{
  if(row.done[i])return;
  const slot=remaining++,short=missed&&slot===0;
  const prefix=base.includes(" · ")?base.split(" · ")[0]+" · ":"";
  const cue=focus&&slot%2===0?focus.topic+" · "+cues[focus.topic]:"";
  const challenge=count+slot>=6?"Without hints, name the move, reply and follow-up. Check all three.":
   count+slot>=3?"Compare two moves and calculate the strongest reply to each.":"Predict the best reply before checking.";
  if(short)tasks[i]=prefix+"3-minute catch-up · "+(cue||"Replay this decision once without hints.")+" Check one reply and stop.";
  else if(cue)tasks[i]=prefix+cue+" "+challenge;
  else if(count&&slot===0)tasks[i]=base+" "+(count<3?"Hide the line and score one point for predicting the reply.":challenge);
  tasks[i]=tasks[i].slice(0,600);
 });
 return {tasks,next,missed,reason};
}
