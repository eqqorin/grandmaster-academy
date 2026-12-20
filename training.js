import { Chess } from "./assets/chess.mjs";
const el = (id) => document.getElementById(id),
  kv = "gm-drills66:" + (globalThis.academyLocalProfile || "guest");
const day = () => Math.floor(Date.now() / 86400000);
const week = () => Math.floor((day() + 3) / 7);
let data = {},
  recent = [],
  prior = [],
  persisted = true;
try {
  data = JSON.parse(localStorage.getItem(kv)) || {};
} catch {}
function save() {
  try {
    localStorage.setItem(kv, JSON.stringify(data));
    persisted = true;
  } catch {
    persisted = false;
  }
}
export function record(k) {
  if (data.week !== week()) {
    data.week = week();
    data.actions = {};
  }
  const d = day();
  if (k === "visit" && data.last === d) return;
  if (k === "visit") {
    data.visits = data.last === d - 1 ? data.visits + 1 : 1;
    data.last = d;
  } else if (data.trained !== d) {
    data.streak = data.trained === d - 1 ? data.streak + 1 : 1;
    data.trained = d;
  }
  data.actions[k] = (data.actions[k] || 0) + 1;
  save();
}
export function drills(limit = 5) {
  const remaining = new Map();
  for (const c of data.cards || [])
    if (!c.solved) remaining.set(c.theme, (remaining.get(c.theme) || 0) + 1);
  return (data.cards || [])
    .slice()
    .sort(
      (a, b) =>
        (a.solved || 0) - (b.solved || 0) ||
        (remaining.get(b.theme) || 0) - (remaining.get(a.theme) || 0) ||
        b.loss - a.loss,
    )
    .slice(0, limit);
}
export function complete(card) {
  if (!card.solved) {
    card.solved = Date.now();
    record("drill");
  }
}
export function accuracy(rows) {
  return Math.round(
    (100 *
      rows.reduce(
        (total, r) => total + Math.exp(-Math.min(r.loss, 10) / 3),
        0,
      )) /
      rows.length,
  );
}
export function motif(row) {
  const game = new Chess(row.fen);
  const m = game.move(row.bestU);
  if (game.isCheckmate()) return "Missed checkmate";
  if (
    m.piece === "n" &&
    game
      .board()
      .flat()
      .filter(
        (p) =>
          p &&
          p.color !== m.color &&
          ["q", "r", "k"].includes(p.type) &&
          game.attackers(p.square, m.color).includes(m.to),
      ).length >= 2
  )
    return "Knight fork";
  const actual = new Chess(row.fen);
  actual.move(row.played);
  if (actual.moves().some((s) => s.endsWith("#"))) return "Prevent checkmate";
  if (m.promotion) return "Promotion";
  if (m.captured) return "Find the capture";
  if (m.san.includes("+")) return "Find a forcing check";
  return game.board().flat().filter(Boolean).length <= 10
    ? "Endgame technique"
    : "Improve the position";
}
function update() {
  const mine = el("trainingSide").value;
  const rows = recent.filter((r) => r.fen.split(" ")[1] === mine);
  const bad = rows.filter((r) => r.loss >= 0.65 && r.played !== r.bestU);
  const cards = [];
  for (const r of bad) {
    try {
      cards.push({
        fen: r.fen,
        bestU: r.bestU,
        best: r.best,
        san: r.san,
        reply: r.reply,
        pv: r.pv,
        loss: r.loss,
        theme: motif(r),
      });
    } catch {}
  }
  const mark = (c) => c.fen.split(" ").slice(0, 4).join(" ");
  const old = new Map(prior.map((c) => [mark(c), c]));
  for (const c of cards) {
    const id = mark(c);
    if (old.get(id)?.bestU === c.bestU) c.solved = old.get(id)?.solved;
    old.delete(id);
    old.set(id, c);
  }
  data.cards = [...old.values()].slice(-100);
  window.dispatchEvent(new Event("reviewCardsChanged"));
  save();
  const counts = {};
  for (const c of cards) counts[c.theme] = (counts[c.theme] || 0) + 1;
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  el("accuracy66").textContent =
    (rows.length
      ? "Academy accuracy estimate · " +
        accuracy(rows) +
        "% over " +
        rows.length +
        " moves. "
      : "No moves for this side. ") +
    (top
      ? "Focus on " +
        top[0].toLowerCase() +
        " (" +
        top[1] +
        "). " +
        cards.length +
        " positions selected."
      : "No mistakes to drill from this side.") +
    " Based on Stockfish evaluation loss. " +
    (persisted ? "Saved on this device." : "Storage unavailable.");
  el("retryReview").disabled = !data.cards.length;
}
export async function shareCard(title, detail, url, output) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 640;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#17191c";
  ctx.fillRect(0, 0, 1080, 640);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#c9a969";
  ctx.strokeRect(27, 27, 1026, 586);
  ctx.fillStyle = "#e9c988";
  ctx.font = "bold 39px system-ui";
  ctx.fillText("♞  GRANDMASTER ACADEMY", 72, 115);
  ctx.fillStyle = "#faf6ed";
  ctx.font = "bold 80px system-ui";
  ctx.fillText(title, 72, 295, 932);
  ctx.font = "42px system-ui";
  ctx.fillText(detail, 72, 389, 932);
  ctx.fillStyle = "#e9c988";
  ctx.font = "36px system-ui";
  ctx.fillText("gmacademy.app", 72, 555);
  try {
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    const file = new File([blob], "Grandmaster-Academy.png", {
      type: "image/png",
    });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title, text: detail, url });
      return;
    }
    if (navigator.share) {
      await navigator.share({ title, text: title + " · " + detail, url });
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  } catch (e) {
    if (e.name !== "AbortError")
      output.textContent = "Sharing unavailable on this device.";
  }
}
function missions() {
  const root = el("activity66");
  record("visit");
  const streak = data.trained >= day() - 1 ? data.streak : 0;
  root.querySelector(".panel")?.remove();
  const body = document.createElement("div");
  body.className = "panel stack66";
  root.append(body);
  const node = (tag, t) => {
    const n = document.createElement(tag);
    n.textContent = t;
    body.append(n);
    return n;
  };
  node("h3", streak + "-day training streak");
  node("p", data.visits + " consecutive days visiting the Academy");
  node(
    "small",
    "Review games, import a game, complete a study challenge or solve a new mistake drill to extend your training streak. Weekly missions reset on Monday at 00:00 UTC. Progress stays on this device.",
  );
  let done = 0;
  for (const [text, k, goal, id] of [
    ["Visit on three days", "visit", 3, "home"],
    ["Review a game", "review", 1, "gameReview"],
    ["Solve three different mistakes", "drill", 3, "retryGames"],
    ["Find two study moves", "study", 2, "study"],
  ]) {
    const n = Math.min(goal, data.actions[k] || 0);
    if (n === goal) done++;
    const btn = node(
      "button",
      (n === goal ? "✓ " : "") + text + " · " + n + "/" + goal,
    );
    btn.onclick = () => page(id);
  }
  const counts = new Map();
  for (const c of data.cards || []) {
    const v = counts.get(c.theme) || { total: 0, solved: 0 };
    v.total++;
    if (c.solved) v.solved++;
    counts.set(c.theme, v);
  }
  if (counts.size) {
    node("h3", "From your reviewed games");
    const list = [...counts].sort(
      ([, a], [, b]) => b.total - b.solved - (a.total - a.solved),
    );
    const [theme, top] = list[0];
    node(
      "p",
      top.total > top.solved
        ? "Start with " +
            theme.toLowerCase() +
            ". You have " +
            (top.total - top.solved) +
            " positions left in this group."
        : "All saved positions solved. Review another game to find new training ideas.",
    );
    for (const [title, n] of list.slice(0, 4))
      node("small", title + " · " + n.solved + "/" + n.total + " solved");
  }
  const share = node("button", "Share my progress");
  share.className = "primary";
  const out = node("small", persisted ? "" : "Local storage unavailable.");
  share.onclick = () =>
    shareCard(
      streak + "-day training streak",
      done + " of 4 weekly missions completed",
      new URL("./", location.href).href,
      out,
    );
}
export function initTraining() {
  record("visit");
  el("trainingSide").onchange = update;
  el("retryReview").onclick = () => page("retryGames");
  window.addEventListener("review66", (e) => {
    recent = e.detail;
    prior = [...(data.cards || [])];
    record("review");
    el("trainSummary").hidden = false;
    update();
  });
  window.addEventListener("studySolved66", () => record("study"));
  window.addEventListener("visit", (e) => {
    if (e.detail === "activity66") missions();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) record("visit");
  });
}
