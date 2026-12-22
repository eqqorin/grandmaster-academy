// Only the activity category and a generic completion reach the usage
// tracker. Never forward event details, a position, or a game identifier.
export function initSignals125(track) {
  const finish = feature => {
    track(feature);
    track("completed");
  };
  for (const [event,feature] of [
    ["solved123","puzzles"], ["puzzleSolved125","puzzles"],
    ["lessonFinished125","lessons"], ["openingFinished125","openings"],
    ["trioSolved125","daily"], ["rushSolved125","rush"], ["sprintSolved125","youtube"],
    ["matchFinished125","match"], ["botFinished125","practice"]
  ]) window.addEventListener(event,()=>finish(feature));

  // Correspondence games don't fire liveStart, which locks the real-time UI.
  window.addEventListener("dailyMatchStarted125",()=>track("match"));
  // Dragging in the practice arena can suppress the normal board click.
  document.getElementById("aboard")?.addEventListener("pointerdown",e=>{
    if(e.isPrimary && e.button===0) track("practice");
  },{passive:true});
}
