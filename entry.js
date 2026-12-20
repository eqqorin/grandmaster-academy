// Only accept public, non-mutating destinations. Account callbacks and invites take precedence.
const routes = new Set([
  "showmatch","championship","teamBoss","rescueGame","chessDNA","ghost","road","creator","coach",
  "dailyThree", "streams", "watch", "year", "vision", "captures", "variants",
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
  "sprint",
]);
const params = new URLSearchParams(location.search);
const destination = params.get("go");
if (!location.hash && params.size === 1 && routes.has(destination)) {
  page(destination);
  history.replaceState(null, "", location.pathname);
}
