// Only accept public, non-mutating destinations. Account callbacks and invites take precedence.
const routes = new Set([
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
  if(detail==="guessElo")import("./guess88.js?v=88").then(m=>{
    if(currentPage==="guessElo")m.openGuess();
  }).catch(()=>{
    document.getElementById("guessStatus88").textContent="Reconnect and reopen Guess the Elo.";
  });
});
const params = new URLSearchParams(location.search);
const destination = params.get("go");
if (!location.hash && params.size === 1 && routes.has(destination)) {
  page(destination);
  history.replaceState(null, "", location.pathname);
}
