// Only accept public, non-mutating destinations. Account callbacks and invites take precedence.
const routes = new Set([
  "home","library","train","settings","progress","journal84","players","lab","review","arena",
  "rescueGame","chessDNA","ghost","road","creator","coach",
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
  "tactics",
]);
let currentPage;
window.addEventListener("visit",({detail})=>{
  currentPage=detail;
  if(detail==="guessElo")import("./guess88.js?v=90").then(m=>{
    if(currentPage==="guessElo")m.openGuess();
  }).catch(()=>{
    document.getElementById("guessStatus88").textContent="Reconnect and reopen Guess the Elo.";
  });
});
const params = new URLSearchParams(location.search);
const destination = params.get("go");
if (!location.hash && params.size === 1 && routes.has(destination)) {
  page(destination);
  if(window.academyLocalProfile!=="guest")history.replaceState(null, "", location.pathname);
}
// Opening drills are available to both guests and members.
const training=/^opening-(\d{1,2})-([wb])$/.exec(destination||"");
if(!location.hash&&params.size===1&&training&&lessons[+training[1]]&&!window.inMatch){
  const side=document.getElementById("color");
  side.value=training[2];
  side.dispatchEvent(new Event("change"));
  openLesson(+training[1],true);
  if(window.academyLocalProfile!=="guest")history.replaceState(null,"",location.pathname);
}
