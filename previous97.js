import { analysisSteps97, analyzePuzzle97 } from "./puzzle-analysis97.js?v=97";
import { recordPuzzle99 } from "./puzzle-log99.js?v=170";

// Only keep the last completed line in this tab. The starter and lab boards
// share a slot so the sixth starter stays available when the lab opens.
window.previousPuzzle97 = function ({fen, moves, title}, group = "regular") {
  if (window.inMatch) return;
  const puzzle = {fen, moves:[...moves], title};
  let last;
  try { last = analysisSteps97(puzzle).at(-1).label.split(" ").at(-1); }
  catch { return; }
  if (group === "daily" || group === "trio") {
    recordPuzzle99({...puzzle, mode:group === "daily" ? "Daily puzzle" : "Daily Three"}, "solved");
  }
  for (const slot of (globalThis.academyViews ?? document).querySelectorAll("[data-previous97]")) {
    if (slot.dataset.previous97 !== group) continue;
    const status = document.createElement("span");
    status.setAttribute("role","status");
    status.textContent = "Solved · " + last;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Analyze";
    button.title = "Analyze the previous puzzle";
    button.setAttribute("aria-haspopup","dialog");
    button.onclick = () => {
      if (!analyzePuzzle97(puzzle)) {
        status.textContent = window.inMatch ? "Finish your match first." : "Analysis unavailable.";
        return;
      }
      if (group === "trio") window.dispatchEvent(new Event("trioAnalysis97"));
    };
    slot.replaceChildren(status, button);
    slot.hidden = false;
  }
  // Only completed public training puzzles. Daily Three can contain a
  // private game position, so never send its board to the card renderer.
  if(group==="regular")window.dispatchEvent(new CustomEvent("solved123",{
    detail:{fen,plies:puzzle.moves.length}
  }));
};
window.addEventListener("identityChanged", () => {
  for (const slot of (globalThis.academyViews ?? document).querySelectorAll("[data-previous97]")) {
    slot.hidden = true;
    slot.replaceChildren();
  }
});
