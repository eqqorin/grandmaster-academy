import {
  el,
  add,
  panel,
  nav,
  button,
  root,
  progress,
} from "./ui68.js?v=85";
import { openRescue, practice, stopPractice } from "./practice.js?v=85";
import { historyData, pieceNames } from "./profile68.js?v=85";
import { lessons, leaveLessons } from "./lessons68.js?v=85";
import { drills } from "./training.js?v=85";
let ticket = 0,
  view = "home",
  deep = null;
function heading(parent, small, title, desc) {
  const box = panel(parent);
  add(box, "small", small, "gold68");
  add(box, "h3", title);
  if (desc) add(box, "p", desc);
  return box;
}
function dnaView(r, { dna, offline }) {
  const card = heading(
    r,
    "YOUR MOVE PROFILE",
    dna.identity,
    dna.count
      ? dna.count +
          " moves · " +
          dna.white +
          " White and " +
          dna.black +
          " Black game samples"
      : "Finish an online game or add a PGN from Game review to discover your tendencies.",
  );
  if (offline)
    add(
      card,
      "small",
      "Online history unavailable. Showing local samples only.",
    );
  if (dna.count) {
    const chips = add(card, "div", "", "metrics68");
    for (const [title, value] of [
      ["Captures", dna.captures + "%"],
      ["Checks", dna.checks + "%"],
      ["Center moves", dna.center + "%"],
      ["Castled", dna.castled + " games"],
    ]) {
      const x = add(chips, "div");
      add(x, "strong", value);
      add(x, "small", title);
    }
    add(card, "p", "Most common first move · " + dna.opening);
    for (const [k, n] of Object.entries(dna.pieces).sort(
      (a, b) => b[1] - a[1],
    )) {
      const row = add(card, "div", "", "hist68");
      add(row, "span", pieceNames[k]);
      progress(row, n, dna.count);
      add(row, "small", String(n));
    }
    add(
      card,
      "small",
      "Based on the first 30 moves per side from recent online games and PGNs you added on this device. Repeated lines count once. This describes your sample, not your playing strength.",
    );
    nav(card, "Face my ghost", "ghost", true);
  }
  nav(card, "Review a game", "gameReview");
  nav(card, "Road to 1000", "road");
}
function road(r, d) {
  const rating = Number.isFinite(d.rating) ? d.rating : null;
  const aim =
    rating === null || rating < 1000
      ? 1000
      : 100 * (Math.floor(rating / 100) + 1);
  const card = heading(
    r,
    "PERSONAL TRAINING",
    rating === null ? "Road to 1000" : rating + " → " + aim + " Elo",
    rating === null
      ? "Start with free practice. Sign in and choose a name to track your Academy rating."
      : d.games + " completed rated games · Overall Academy rating",
  );
  if (rating !== null) {
    progress(card, Math.max(0, rating), aim);
    const badges = add(card, "div", "", "badges68");
    for (const goal of [400, 600, 800, 900, 1000, ...(aim > 1000 ? [aim] : [])])
      add(
        badges,
        "span",
        (rating >= goal ? "✓ " : "") + goal,
        rating >= goal ? "gold68" : "",
      );
    add(
      card,
      "small",
      "Milestones reflect your current rating, including your starting level. Games against bots never change this rating.",
    );
  }
  if (d.offline) add(card, "small", "Reconnect for your latest rating.");
  const weak = drills(100).filter((c) => !c.solved),
    focus = weak[0]?.theme;
  const stage = rating ?? 400;
  const plan = heading(
    r,
    "YOUR NEXT SESSION",
    focus ||
      (stage < 600
        ? "Keep your pieces safe"
        : stage < 800
          ? "Spot forcing moves"
          : stage < 1000
            ? "Convert an advantage"
            : "Calculate a second line"),
    focus
      ? weak.length +
          " unsolved positions from your reviews. Start with your recurring mistakes."
      : d.dna.games >= 3 && d.dna.castled < d.dna.games / 2
        ? "You castled in fewer than half of your sampled games. Check king safety before your next attack."
        : "Play slowly enough to check what your opponent threatens.",
  );
  const steps = [
    [
      focus ? "Revisit " + focus.toLowerCase() : "Train three positions",
      focus ? "retryGames" : "dailyThree",
    ],
    [
      stage < 600
        ? "Finish a basic mate"
        : stage < 800
          ? "Study tactical patterns"
          : stage < 1000
            ? "Practice a rook ending"
            : "Prepare your openings",
      stage < 600
        ? "arena"
        : stage < 800
          ? "tactics"
          : stage < 1000
            ? "endings"
            : "explorer",
    ],
    ["My coach", "coach"],
    [
      rating === null ? "Set up online play" : "Play a rated Rapid game",
      "online",
    ],
    ["Review your game", "gameReview"],
  ];
  steps.forEach(([name, id], i) => nav(plan, i + 1 + ". " + name, id, i === 0));
  if (!d.named) nav(plan, "Account", "account");
}
async function render(id) {
  const t = ++ticket;
  view = id;
  stopPractice();
  leaveLessons();
  if (id === "creator") {
    const target = deep;
    deep = null;
    return lessons(target);
  }
  if (["ghost", "rescueGame"].includes(id)) return practice(id);
  const draw = {
    chessDNA: dnaView,
    road,
  }[id];
  if (!draw) return;
  const r = root(id);
  r.textContent = "Loading…";
  try {
    const data = await historyData();
    if (t !== ticket) return;
    r.replaceChildren();
    draw(r, data);
  } catch {
    if (t !== ticket) return;
    r.replaceChildren();
    const box = panel(r);
    add(box, "p", "This feature needs an online connection.");
    button(box, "Retry", () => render(id));
    nav(box, "Home", "home");
  }
}
window.addEventListener("visit", (e) => render(e.detail));
window.addEventListener("identityChanged", () => {
  if (el(view)?.classList.contains("hub68")) render(view);
});
window.addEventListener("liveStart", () => {
  stopPractice();
});
// Open the existing reader without unloading the player's review or study draft.
const isTarget = (id) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id || "");
export function openPublishedLesson(id) {
  if (window.inMatch || !isTarget(id)) return;
  deep = id;
  page("creator");
}
const params = new URLSearchParams(location.search),
  target = params.get("lesson");
if (
  !location.hash &&
  params.size === 1 &&
  isTarget(target)
) {
  deep = target;
  page("creator");
} else if (location.hash.startsWith("#rescue=") && !params.has("code")) {
  try {
    openRescue(decodeURIComponent(location.hash.slice(8)));
  } catch {
    page("rescueGame");
    const box = panel(root("rescueGame"));
    add(
      box,
      "p",
      "This rescue link contains an invalid or finished position. Ask for a new link.",
    );
  }
}
window.addEventListener("hashchange", () => {
  if (!window.inMatch && location.hash.startsWith("#rescue=")) {
    try {
      openRescue(decodeURIComponent(location.hash.slice(8)));
    } catch {
      page("rescueGame");
    }
  }
});
