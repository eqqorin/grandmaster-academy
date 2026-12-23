// Only the activity category and a generic completion reach the usage
// tracker. Never forward event details, a position, or a game identifier.
export function initSignals125(track) {
  const finish = feature => {
    track(feature);
    track("completed");
  };
  for (const [event,feature] of [
    ["solved123","puzzles"], ["puzzleSolved125","puzzles"],
    ["studySolved66","lessons"], ["lessonFinished125","lessons"], ["openingFinished125","openings"],
    ["trioSolved125","daily"], ["rushSolved125","rush"], ["sprintSolved125","youtube"],
    ["matchFinished125","match"], ["botFinished125","practice"]
  ]) window.addEventListener(event,()=>finish(feature));

  for (const [event,feature] of [
    ["sprintMenu125","puzzlelist"],["sprintStarted125","youtube"],["rushStarted125","rush"]
  ]) window.addEventListener(event,()=>track(feature));
  // Double Take replaces the contents of the clicked button synchronously.
  // Save the button before the handler runs, then inspect only its outcome.
  document.addEventListener("click",event=>{
    const option=event.target.closest?.("#double97 .dtOption");
    if (!option || option.disabled || window.inMatch) return;
    track("puzzles");
    queueMicrotask(()=>{if(option.dataset.solved==="true")track("completed");});
  },true);
  // Correspondence games don't fire liveStart, which locks the real-time UI.
  window.addEventListener("dailyMatchStarted125",()=>track("match"));
  // Dragging in the practice arena can suppress the normal board click.
  (globalThis.academyViews ?? document).getElementById("aboard")?.addEventListener("pointerdown",e=>{
    if(e.isPrimary && e.button===0) track("practice");
  },{passive:true});
}

export const preference = "gm-analytics115-off";
export function browserOptOut() {
  return navigator.globalPrivacyControl === true || ["1","yes"].includes(navigator.doNotTrack)
    || window.doNotTrack === "1";
}
export function enabled() {
  if (browserOptOut()) return false;
  try { return localStorage.getItem(preference) !== "1"; } catch { return false; }
}

// Shared by the main app and the separately loaded daily puzzles.
// Never use a URL, client clock or application form to assign a player's group.
export function usage125(request, allowed) {
  let day, sent=new Set(), open, lastSent=0, lastArea="";
  const reset=()=>{sent=new Set();open=undefined;lastSent=0;lastArea="";};
  function track(code) {
    if (document.hidden || !allowed(code) || !enabled()) return;
    if (open===false && ["puzzlelist","training","playmenu","completed"].includes(code)) code="active";
    // Client dates only suppress duplicate requests. The server sets the day,
    // session cutoff and maximum stage across reloads, devices and other tabs.
    const now=Date.now(), stamp=new Date(now).toISOString().slice(0,10);
    if (stamp!==day) {day=stamp;sent=new Set();lastArea="";}
    const changed=code!=="active" && code!=="completed" && code!==lastArea;
    if (sent.has(code) && !(open && (changed || now-lastSent>=60000))) return;
    if (changed) lastArea=code;
    const pending=sent;
    pending.add(code);
    lastSent=now;
    request("track",{feature:code}).then(data=>{
      if (sent===pending && open!==false) open=data?.open===true;
    }).catch(()=>pending.delete(code));
  }
  function input() {
    // Ignore idle tabs. Only interactions can extend a first session.
    if (Date.now()-lastSent>=60000) track("active");
  }
  document.addEventListener("pointerdown",input,{passive:true});
  document.addEventListener("keydown",input);
  document.addEventListener("visibilitychange",()=>track("active"));
  window.addEventListener("online",()=>track("active"));
  window.addEventListener("identityChanged",reset);
  return track;
}
