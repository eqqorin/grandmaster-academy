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
// Practice is local to this training profile. Only the first solve counts
// towards weekly missions. Replaying early cannot advance the recall interval.
const due = c => Number.isInteger(c.dueDay) && c.dueDay <= day();
export function recallQueue() {
  const cards=drills(100);
  const reviews=cards.filter(due).sort((a,b)=>a.dueDay-b.dueDay || b.loss-a.loss);
  const fresh=cards.filter(c=>!c.solved && !due(c));
  return reviews.concat(fresh);
}
export function recallStatus() {
  const cards=data.cards||[], finished=cards.filter(c=>c.repetitions===4).length;
  const upcoming=cards.filter(c=>Number.isInteger(c.dueDay)).map(c=>c.dueDay);
  const pending=upcoming.filter(n=>n<=day()).length;
  if (pending) return pending+" due for recall today";
  if (upcoming.length) {
    const delta=Math.min(...upcoming)-day();
    return "Next recall "+(delta===1?"tomorrow":"in "+delta+" days")+" · Practice now";
  }
  return finished ? finished+" remembered · Revisit positions" : "";
}
export function complete(card, assisted=false) {
  const first = !card.solved;
  if (first || due(card)) {
    const step=assisted ? 0 : Math.min(4,(card.repetitions || 0)+1);
    card.repetitions=step;
    card.dueDay=step===4 ? null : day()+[1,1,3,7][step];
    card.lastHelp=assisted;
    if (first) {
      card.firstWin=!assisted;
      card.solved = Date.now();
      record("drill");
    } else record("recall");
    window.dispatchEvent(new Event("recallChanged"));
  }
  if (!persisted) return "Storage unavailable. Keep this tab open to continue.";
  if (card.repetitions===4) return "You remembered this line on three return visits.";
  if (!Number.isInteger(card.dueDay)) return "Already practiced.";
  const days=card.dueDay-day();
  return days===1 ? "Try this again tomorrow." : "Try this again in "+days+" days.";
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
// Re-reviewing the same move sequence replaces its evidence, even when the
// chosen color changes. This compact key is local, never used for authorization.
function reviewKey(rows) {
  const moves = rows[0].fen+"|"+rows.map(r=>r.played).join(" ");
  let a=2166136261,b=5381;
  for(const letter of moves) {
    a=Math.imul(a^letter.charCodeAt(0),16777619);
    b=Math.imul(b,33)^letter.charCodeAt(0);
  }
  return (a>>>0).toString(36)+"."+(b>>>0).toString(36);
}
function update() {
  if(!recent.length || el("trainSummary").hidden) return;
  const source=reviewKey(recent);
  const mine = el("trainingSide").value;
  const rows = recent.filter((r) => r.fen.split(" ")[1] === mine);
  const bad = rows.filter((r) => r.loss >= 0.65 && r.played !== r.bestU);
  const cards = [];
  for (const r of bad) {
    try {
      cards.push({
        source, fen: r.fen,
        lost:el("trainingSide").dataset?.result===(mine==="w"?"0-1":"1-0"),
        bestU: r.bestU,
        best: r.best,
        san: r.san,
        reply: r.reply,
        pv: r.pv,
        line: r.line?.slice(0,6),
        playedLine: recent.slice(recent.indexOf(r),recent.indexOf(r)+6).map(row=>row.san),
        beforeText:r.beforeText, afterText:r.afterText, bestText:r.bestText,
        loss: r.loss,
        theme: motif(r),
      });
    } catch {}
  }
  const mark = (c) => c.fen.split(" ").slice(0, 4).join(" ");
  const old = new Map(prior.filter(c=>c.source!==source).map((c) => [mark(c), c]));
  const current = new Map((data.cards || []).map(c=>[mark(c),c]));
  for (const c of cards) {
    const id = mark(c);
    const prev = current.get(id) || old.get(id);
    if (prev?.bestU === c.bestU) {
      for (const k of ["solved","repetitions","dueDay","lastHelp","firstWin"]) c[k]=prev[k];
    }
    old.delete(id);
    old.set(id, c);
  }
  data.cards = [...old.values()].slice(-100);
  save();
  window.dispatchEvent(new CustomEvent("reviewCardsChanged", {detail:{source,rows,cards,all:recent}}));
  // Lead with the position the replay button actually opens, even if a
  // different motif occurred more often. Keep saved drills across reviews.
  const featured = cards.filter(c=>data.cards.includes(c)).sort((a,b)=>b.loss-a.loss)[0];
  const side = mine === "w" ? "White" : "Black";
  const count = rows.length;
  const summary = count + (count === 1 ? " move" : " moves") + " as " + side;
  const targets = cards.length + (cards.length === 1 ? " position to practice" : " positions to practice");
  const turn = featured && rows.find(r=>r.fen===featured.fen);
  el("skill94").textContent = featured ? featured.theme :
    count ? "No major misses" : "No moves to review";
  const prompt = el("cue94");
  prompt.hidden = !featured;
  prompt.textContent = featured ? (featured.reply ?
    "After " + featured.san + ", " + (mine === "w" ? "Black" : "White") + " can play " + featured.reply + ". Can you find a better move?" :
    "What would you play instead of " + featured.san + "?") : "";
  el("accuracy66").textContent = (featured ? summary + " · " + targets :
    count ? summary + " · No training positions at this depth." : "Choose the other side to review its moves.") +
    (persisted ? "" : " Storage unavailable.");
  const replay = el("retryReview");
  replay.hidden = replay.disabled = !data.cards.length;
  replay.textContent = turn ? "Replay " + turn.number + " " + turn.san : "My saved positions";
  el("retryReview").onclick = () => openDrill(featured);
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
    "Review games, import a game, complete a study challenge or solve a new mistake drill to extend your training streak. Weekly missions reset on Monday at 00:00 UTC. Training history is included in account sync.",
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
    const learned=data.cards.filter(c=>c.repetitions===4).length;
    if (learned) node("p",learned+" positions remembered across three spaced retries.");
    if (recallStatus()) node("button",recallStatus()).onclick=()=>page("retryGames");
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
let firstCard;
export function openDrill(card) {
  if (window.inMatch) return;
  firstCard=card;
  page("retryGames");
}
export function nextDrills() {
  const selected=firstCard;
  firstCard=null;
  const choices=recallQueue();
  if (!choices.length && !selected) return drills(100).sort((a,b)=>(a.dueDay??Infinity)-(b.dueDay??Infinity)).slice(0,5);
  return [...new Set([selected,...choices].filter(Boolean))].slice(0,5);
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
