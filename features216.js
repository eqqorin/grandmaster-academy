// The shell owns the session and live match. Optional views never create a
// second auth client or re-run training subscriptions on navigation.
import { initTraining } from "./training.js?v=123";
initTraining();

const byId = id => document.getElementById(id);
const boards = new Set(["analysisBoard","editor","explorer","endings",
  "retryGames","importGame","scanner","chessClock"]);
let visitBoard, layout, openGame, pendingGame;
let revision = 0;
const notice = document.createElement("p");
notice.setAttribute("role", "status");

function leave() {
  revision++;
  notice.remove();
  notice.replaceChildren();
  pendingGame = null;
  if (layout?.isConnected) {
    window.dispatchEvent(new Event("leaveReview216"));
    layout.remove();
  }
  visitBoard?.("");
}

async function activate(id, game) {
  const token = ++revision;
  const current = () => token === revision && !window.inMatch;
  notice.remove();
  if (id !== "gameReview" && layout?.isConnected) {
    window.dispatchEvent(new Event("leaveReview216"));
    layout.remove();
  }
  if (visitBoard) visitBoard(id);
  if (id !== "gameReview" && (!boards.has(id) || visitBoard)) return;
  const root = byId(id);
  try {
    if (id === "gameReview") {
      if (!layout) {
        byId("reviewSetup").inert = true;
        notice.textContent = "Opening game review…";
        root.prepend(notice);
        const [view] = await Promise.all([
          import("./review-layout216.js"), import("./review.js?v=216")
        ]);
        if (!current()) return;
        layout = view.mount();
        window.dispatchEvent(new CustomEvent("mountReview216", {
          detail: callback => { openGame = callback; }
        }));
        byId("reviewSetup").inert = false;
      } else if (!layout.isConnected) {
        byId("reviewWorkspace").prepend(layout);
      }
      if (game) openGame(...game);
    } else {
      notice.textContent = "Opening chess tools…";
      root.append(notice);
      const module = await import("./boards.js?v=216");
      if (!current()) return;
      visitBoard = module.mount();
      visitBoard(id);
    }
    if (current()) notice.remove();
  } catch (error) {
    if (!current()) return;
    console.error(error);
    notice.textContent = "Could not open this tool. ";
    const retry = document.createElement("button");
    retry.textContent = "Retry";
    retry.onclick = () => { if (current()) void activate(id, game); };
    notice.append(retry);
    root.prepend(notice);
  }
}

// Capture the destination before legacy visit handlers query the new view.
window.addEventListener("visit", ({detail}) => {
  const game = pendingGame;
  pendingGame = null;
  void activate(detail, game);
}, {capture:true});
for (const event of ["liveStart","identityChanged","pagehide"])
  window.addEventListener(event, leave);

window.academyReview = (...args) => {
  if (window.inMatch) return;
  pendingGame = args;
  window.page("gameReview");
};
byId("reviewCurrent").onclick = () => {
  if (window.inMatch) return;
  byId("pgnout").click();
  byId("reviewPGN").value = byId("pgnbox").value;
  byId("trainingSide").value = byId("aside").value;
  window.page("gameReview");
};
