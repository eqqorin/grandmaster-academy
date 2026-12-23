// Only accept public, non-mutating destinations. Account callbacks and invites take precedence.
const routes = new Set([
  "home","library","train","settings","progress","journal84","players","lab","review","arena",
  "road","creator","coach",
  "guessElo", "dailyThree", "watch", "vision", "captures", "variants",
  "rush",
  "analysisBoard",
  "gameReview",
  "retryGames",
  "explorer",
  "chessClock",
  "circle",
  "activity66",
  "editor",
  "scanner",
  "endings",
  "importGame",
  "online",
  "study",
  "support",
  "paths",
  "tactics", "starter97", "double97",
]);
let currentPage;
window.addEventListener("visit",({detail})=>{
  currentPage=detail;
  if(detail==="guessElo")import("./guess88.js?v=123").then(m=>{
    if(currentPage==="guessElo")m.openGuess();
  }).catch(()=>{
    (globalThis.academyViews ?? document).getElementById("guessStatus88").textContent="Reconnect and reopen Academy Rating Reveal.";
  });
});
const params = new URLSearchParams(location.search);
const destination = params.get("go");
const pair97=destination==="double97" && params.size===2 && /^(?:[1-9]|1[0-9]|2[0-4])$/.test(params.get("pair")||"");
const race99=destination==="lab" && params.size===2 && params.has("race");
if (!location.hash && (params.size === 1 || pair97 || race99) && routes.has(destination)) {
  // Legacy public puzzle links now land in the full training pool.
  openDestination97(destination==="tactics"?"lab":["starter97","captures"].includes(destination)?"paths":destination);
  if(!race99 && window.academyLocalProfile!=="guest")history.replaceState(null, "", location.pathname);
}
// Opening drills are available to both guests and members.
const training=/^opening-(\d{1,2})-([wb])$/.exec(destination||"");
if(!location.hash&&params.size===1&&training&&lessons[+training[1]]&&!window.inMatch){
  const side=(globalThis.academyViews ?? document).getElementById("color");
  side.value=training[2];
  side.dispatchEvent(new Event("change"));
  openLesson(+training[1],true);
  if(window.academyLocalProfile!=="guest")history.replaceState(null,"",location.pathname);
}
