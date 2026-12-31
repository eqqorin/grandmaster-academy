import {
  el,
  add,
  panel,
  nav,
  button,
  root,
  progress,
} from "./ui68.js?v=125";
import { historyData } from "./profile68.js?v=125";
import { lessons, leaveLessons } from "./lessons68.js?v=125";
import { drills } from "./training.js?v=123";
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
      "Milestones reflect your current rating, including your starting level. Games against Crownforge never change this rating.",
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
          ? "lab"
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
  nav(plan, "Training paths · 1000, 1500, 2000", "progress");
  if (!d.named) nav(plan, "Account", "account");
}
async function render(id) {
  const t = ++ticket;
  view = id;
  leaveLessons();
  if (id === "creator") {
    const target = deep;
    deep = null;
    return lessons(target);
  }
  if (id !== "road") return;
  const r = root(id);
  r.textContent = "Loading…";
  try {
    const data = await historyData();
    if (t !== ticket) return;
    r.replaceChildren();
    road(r, data);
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
}
