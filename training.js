import { Chess } from "./assets/chess.mjs";
const el = (id) => (globalThis.academyViews ?? document).getElementById(id),
  kv = "gm-drills66:" + (globalThis.academyLocalProfile || "guest");
const day = () => Math.floor(Date.now() / 86400000);
const week = () => Math.floor((day() + 3) / 7);
let data = {},
  recent = [],
  prior = [],
  snapshot = null,
  persisted = true;
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
function unpack(raw) {
  if (raw == null) return {};
  const value = JSON.parse(raw);
  if (!value || Array.isArray(value) || typeof value !== "object")
    throw Error("Unreadable training record.");
  return value;
}
// A second tab can make progress, restore a backup, or clear this profile.
// Refresh changed fields before writing, retaining live drill references when
// only a lesson or assessment changed. Never union a cleared record back in.
function refresh() {
  const raw = localStorage.getItem(kv);
  if (snapshot === raw) return;
  const before = unpack(snapshot), current = unpack(raw);
  for (const key of new Set([...Object.keys(before),...Object.keys(current)])) {
    if (same(before[key],current[key])) continue;
    if (!Object.hasOwn(current,key)) delete data[key];
    else if (key !== "__proto__") data[key] = current[key];
  }
  snapshot = raw;
}
try { refresh() } catch {}
function save(value = data) {
  try {
    if (value === data) refresh();
    else if (snapshot !== localStorage.getItem(kv)) throw Error("Training record changed.");
    const raw = JSON.stringify(value);
    localStorage.setItem(kv, raw);
    snapshot = raw;
    data = value;
    persisted = true;
  } catch {
    persisted = false;
    if (value !== data) throw Error("Training progress could not be saved.");
  }
}
export function creditFirstMate() {
  refresh();
  if (data.trained >= day()) return;
  record("study");
  const label=el("streak78")?.querySelector("b");
  if(label)label.textContent=data.streak+"-day streak";
  window.dispatchEvent(new Event("storageChanged291"));
}
export function record(k) {
  try { refresh() } catch {}
  if (increment(data,k)) save();
}
function increment(data,k) {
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
  return true;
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
  const scored=rows.filter(r=>r.quality!==null);
  if(!scored.length)return 0;
  if(scored.every(r=>Number.isFinite(r.quality)))
    return Math.round(scored.reduce((sum,r)=>sum+r.quality,0)/scored.length);
  rows=scored;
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
  const bad = rows.filter((r) => (r.needsReview ?? r.loss >= 0.65) && r.played !== r.bestU);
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
  try {
    const { showResult117 } = await import("./result117.js?v=123");
    return await showResult117(title, detail, url);
  } catch {
    if (output) output.textContent = "Couldn’t make the image. Reconnect and try again.";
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
let firstCard,focusCards;
export function trainFocus200(cards){
  if(window.inMatch||!cards.length)return;
  firstCard=null;
  focusCards=cards.slice(0,5);
  page("retryGames");
}
export function openDrill(card) {
  if (window.inMatch) return;
  focusCards=null;
  firstCard=card;
  page("retryGames");
}
export function nextDrills() {
  if(focusCards){
    const batch=focusCards;
    focusCards=null;
    return batch;
  }
  const selected=firstCard;
  firstCard=null;
  const choices=recallQueue();
  if (!choices.length && !selected) return drills(100).sort((a,b)=>(a.dueDay??Infinity)-(b.dueDay??Infinity)).slice(0,5);
  return [...new Set([selected,...choices].filter(Boolean))].slice(0,5);
}
export function initTraining() {
  window.addEventListener("progressLive286",({detail})=>{
    if(!detail.changed.includes("drills"))return;
    refresh();
    if(!el("activity66").classList.contains("hidden"))missions();
  });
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

// Reuse the player's revision-checked training backup, retaining only metrics.
// Keep this module as the sole writer of gm-drills66 across all training modes.
export function reportHistory141(next) {
  if (next && JSON.stringify(next) !== JSON.stringify(data.history141)) {
    data.history141 = next;
    save();
  }
  return data.history141;
}

// Keep a separate baseline for each open editor. Reads and successful writes
// establish it, unrelated activity in this tab must not move it forward.
const seen142 = {
  curriculum142: data.curriculum142 || {},
  weekly142: data.weekly142 || [],
  decision194: data.decision194 || {},
};
function progress142(field,next,activity) {
  const weekly = field === "weekly142";
  try { refresh() } catch {
    if (next) throw Error("Training progress could not be saved.");
  }
  const current = data[field] || (weekly ? [] : {});
  if (!next) {
    seen142[field] = current;
    return structuredClone(current);
  }
  const byId = entries => weekly ? Object.fromEntries(entries.map(p=>[p.week,p])) : entries;
  const previous = byId(seen142[field]), incoming = byId(next);
  const merged = {...byId(current)};
  // Apply just the lesson/week the caller changed. For a conflict on the
  // same item, keep the stored result (including a deletion or first score).
  for (const id of new Set([...Object.keys(previous), ...Object.keys(incoming)])) {
    if (same(previous[id],incoming[id])) continue;
    if (!same(previous[id],merged[id])) throw Error("Training progress changed. Reopen the plan.");
    if (!Object.hasOwn(incoming,id)) delete merged[id];
    else if (id !== "__proto__") merged[id] = incoming[id];
  }
  const updated = weekly ? Object.values(merged).sort((a,b)=>b.week-a.week).slice(0,12) : merged;
  const draft = {...data, actions:{...data.actions}, [field]:structuredClone(updated)};
  increment(draft,activity);
  save(draft);
  seen142[field] = draft[field];
  globalThis.window?.dispatchEvent?.(new Event("save85"));
  return structuredClone(draft[field]);
}
// One compact set of per-lesson results, alongside the saved training record.
export function curriculumProgress142(next) {
  return progress142("curriculum142",next,"lesson");
}

// Keep the 12 most recent weekly assessments in this player's existing backup.
export function weeklyResults142(next) {
  return progress142("weekly142",next,"weeklyCheck");
}

// First decisions are stored with the existing profile-scoped training backup.
export function decisionResults194(next) {
  return progress142('decision194',next,'decisionLab');
}
