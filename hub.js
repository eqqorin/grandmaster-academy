import {
  el,
  add,
  panel,
  nav,
  controls,
  button,
  root,
  read,
  progress,
  events,
} from "./ui68.js?v=73";
import { banner, exhibition, stopExhibition } from "./match.js?v=73";
import { openRescue, practice, stopPractice } from "./practice.js?v=73";
import { historyData, pieceNames } from "./profile68.js?v=73";
import { lessons, leaveLessons } from "./lessons68.js?v=73";
import { drills } from "./training.js?v=67";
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
  const progressLocal = read("campaign", 0),
    weak = drills(100).filter((c) => !c.solved),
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
    ["Campaign · " + progressLocal + "/7 opponents defeated", "adventure"],
    [
      rating === null ? "Set up online play" : "Play a rated Rapid game",
      "online",
    ],
    ["Review your game", "gameReview"],
  ];
  steps.forEach(([name, id], i) => nav(plan, i + 1 + ". " + name, id, i === 0));
  if (!d.named) nav(plan, "Account", "account");
}
function season(r, s) {
  const box = heading(
    r,
    "MONTHLY SEASON · " + s.month.slice(0, 7),
    "Academy Championships",
    "Win 3 points for a victory or 1 for a draw. The first three eligible games per opponent each UTC day count. Play at least six moves each or finish by checkmate in rated matchmaking.",
  );
  if (s.standing)
    add(
      box,
      "strong",
      "You · #" + s.standing.place + " · " + s.standing.points + " pts",
      "gold68",
    );
  nav(box, "Play online", "online", true);
  nav(box, "Full standings", "hall");
  const top = panel(r);
  add(top, "h3", "Championship standings");
  if (!s.leaders.length) add(top, "p", "No scoring games yet this month.");
  for (const t of s.leaders) {
    const row = add(top, "div", "", "row68");
    button(
      row,
      "#" + t.place + "  " + t.player + (t.mine ? " · You" : ""),
      () => window.openAcademyPlayer(t.player),
    );
    add(row, "strong", t.points + " pts");
  }
  const awards = heading(
    r,
    "TROPHY CABINET",
    "Past champions",
    "Season results are sealed at the start of each UTC month. The top ten earn permanent medals. The top three and your own awards appear here.",
  );
  for (const t of s.trophies) {
    const row = add(awards, "div", "", "row68");
    add(
      row,
      "strong",
      (t.place === 1 ? "♛ " : t.place === 2 ? "♜ " : "♞ ") +
        t.handle +
        (t.mine ? " · You" : ""),
      t.place <= 3 ? "gold68" : "",
    );
    add(
      row,
      "small",
      t.month.slice(0, 7) + " · #" + t.place + " · " + t.points + " pts",
    );
  }
  if (!s.trophies.length) add(awards, "p", "No completed season trophies yet.");
}
function teamBoss(r, s) {
  const week = Math.floor(Date.parse(s.week) / 604800000),
    name = [
      "The Iron Regent",
      "The Night Marshal",
      "The Ivory Sentinel",
      "The Obsidian Queen",
    ][week % 4];
  const win = s.damage >= s.target;
  const box = heading(
    r,
    "WEEK OF " + s.week + " · COOPERATIVE",
    name,
    win
      ? "Defeated by the Academy"
      : Math.max(0, s.target - s.damage) + " more verified solves to win",
  );
  progress(box, s.damage, s.target);
  add(
    box,
    "strong",
    s.damage + " / " + s.target + " damage · " + s.players + " contributors",
  );
  if (s.named) add(box, "p", "Your contribution · " + s.mine);
  add(
    box,
    "p",
    "Each clean Royal Sprint solve by a named, verified player deals one damage. Only the first attempt on each puzzle counts. Practice and flagged solves do not count.",
  );
  add(
    box,
    "small",
    "The boss changes every Monday at 00:00 UTC. Target strength is five times last week’s contributing players, between 10 and 150.",
  );
  nav(box, "Play Royal Sprint", "sprint", true);
  button(box, "Refresh progress", () => render("teamBoss"));
  if (!s.named) nav(box, "Account", "account");
}
function rivals(r, data, skip) {
  const box = heading(
    r,
    "HEAD TO HEAD",
    "Your rivalries",
    "Only you can see your personal results here. Open a meeting to offer an unrated rematch. For new time controls, invite a mutual friend from Play.",
  );
  if (!data.named) {
    nav(box, "Account", "account");
    nav(box, "Choose player name", "online");
    return;
  }
  if (!data.items.length)
    add(box, "p", "Play another named account to start your record.");
  for (const item of data.items.slice(0, 20)) {
    const card = panel(r);
    add(card, "h3", item.handle);
    add(
      card,
      "p",
      item.wins +
        " wins · " +
        item.draws +
        " draws · " +
        item.losses +
        " losses",
    );
    add(
      card,
      "small",
      "Recent · " + item.recent.join("   ") + " · Newest first",
    );
    const bar = controls(card);
    button(
      bar,
      "Review or rematch",
      () =>
        window.dispatchEvent(
          new CustomEvent("rivalry68", { detail: item.latest }),
        ),
      true,
    );
    button(bar, "Profile", () => window.openAcademyPlayer(item.handle));
  }
  const bar = controls(r);
  if (skip) button(bar, "Previous", () => render("rivalry", skip - 20));
  if (data.items.length > 20)
    button(bar, "Next", () => render("rivalry", skip + 20));
  nav(bar, "Friends", "circle");
  nav(bar, "Play online", "online");
}
async function render(id, skip = 0) {
  const t = ++ticket;
  view = id;
  stopPractice();
  stopExhibition();
  leaveLessons();
  if (id === "home") {
    banner();
    return;
  }
  if (id === "showmatch") {
    const target = deep;
    deep = null;
    return exhibition(target);
  }
  if (id === "creator") {
    const target = deep;
    deep = null;
    return lessons(target);
  }
  if (["adventure", "ghost", "rescueGame"].includes(id)) return practice(id);
  const draw = {
    championship: season,
    teamBoss,
    rivalry: rivals,
    chessDNA: dnaView,
    road,
  }[id];
  if (!draw) return;
  const r = root(id);
  r.textContent = "Loading…";
  try {
    const task = {
      championship: "season",
      teamBoss: "boss",
      rivalry: "rivalries",
    }[id];
    const data = task
      ? await events(task, { offset: skip })
      : await historyData();
    if (t !== ticket) return;
    r.replaceChildren();
    draw(r, data, skip);
  } catch {
    if (t !== ticket) return;
    r.replaceChildren();
    const box = panel(r);
    add(box, "p", "This feature needs an online connection.");
    button(box, "Retry", () => render(id, skip));
    nav(box, "Home", "home");
  }
}
window.addEventListener("visit", (e) => render(e.detail));
window.addEventListener("identityChanged", () => {
  if (el(view)?.classList.contains("hub68")) render(view);
  else banner();
});
window.addEventListener("liveStart", () => {
  stopPractice();
  stopExhibition();
});
// Open the existing reader without unloading the player's review or study draft.
const isTarget = (id) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id || "");
export function openPublishedLesson(id) {
  if (window.inMatch || !isTarget(id)) return;
  deep = id;
  page("creator");
}
const params = new URLSearchParams(location.search),
  target = params.get("exhibition") || params.get("lesson");
if (
  !location.hash &&
  params.size === 1 &&
  isTarget(target)
) {
  deep = target;
  page(params.has("lesson") ? "creator" : "showmatch");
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
} else if (!location.search && !location.hash) banner();
window.addEventListener("hashchange", () => {
  if (!window.inMatch && location.hash.startsWith("#rescue=")) {
    try {
      openRescue(decodeURIComponent(location.hash.slice(8)));
    } catch {
      page("rescueGame");
    }
  }
});
