import { Chess } from "./assets/chess.mjs";
import { signedIn } from "./account.js?v=cloud61";
import { quickStart, request, prepareSearch } from "./online.js?v=78";
import { formatClock, pool } from "./clocks.js?v=69";
import { homePuzzle, nextLesson } from "./academy.js?v=78";
import { puzzles } from "./library-data.js?v=76";
import { books } from "./books.js?v=65";
import { bank } from "./puzzle/bank.js?v=65";
import { flag } from "./gallery.js?v=64";

const el = id => document.getElementById(id);
const art = {
  play:'<path fill="#dda375" d="M30 5Q16 0 10 7L4 14q-2 5 3 4l7-6 5 1-3 4q0 4 4 2l6-5 5-1z"/><path fill="#fff" d="M6 29v-3l3-3 1-4h5l1 4 3 3v3z"/><circle cx="12.5" cy="16" r="4.2" fill="#fafafa"/><path d="M6 28h13" stroke="#bac0cb" stroke-width="2"/>',
  bot:'<path fill="#adafb9" d="M14 3h4v6h-4zm-3 21h10v3l5 2H6l5-2z"/><rect y="11" width="32" height="10" rx="4" fill="#828998"/><rect x="3" y="5" width="26" height="21" rx="5" fill="#e6eff4"/><rect x="6" y="8" width="20" height="15" rx="3" fill="#78accd"/><path d="M11 13v1m10-1v1m-9 3q4 4 8 0" stroke="#263443" stroke-width="2" fill="none" stroke-linecap="round"/>',
  coach:'<path d="M4 16 3 3q0-2 8 4Q16 5 21 7q8-6 8-4L28 16Q29 29 16 29T4 16" fill="#f7e7cd"/><path fill="#c78e67" d="m4 5 7 4-3 8-4-3zm24 0-7 4 3 8 4-3z"/><path d="M10 18v1m12-1v1" stroke="#242120" stroke-width="3.6" stroke-linecap="round"/><path fill="#a26053" d="M13 21h6l-3 3z"/>',
  friend:'<path fill="#cb9666" d="m1 10 8-5 9 3 4 4 6 5-9 10-8-3-9-8z"/><path fill="#edbf8c" d="M31 10 23 5l-9 2-6 7q2 4 6 1l3-2 9 9 5-7zM4 20l5-5 9 9-4 4z"/><path d="m20 22 2 2m-5-6 7 4" stroke="#865535" stroke-width="1.4"/>',
  learn:'<path fill="#017ca2" d="m6 14 10 5 10-5v9q-10 8-20 0z"/><path fill="#1bb5df" d="M0 12 16 3l16 9-16 9z"/><path stroke="#5ed4f2" d="m1 12 15 8 15-8" fill="none" stroke-width="2"/><path stroke="#eac155" d="M29 14v11" stroke-width="1.7"/><circle fill="#edc468" cx="29" cy="25" r="2"/>',
  puzzle:'<path fill="#ba4c23" d="M2 15 19 5l11 9v5L14 30 2 21Z"/><path fill="#f28c3d" d="M2 15 8 11q5 5 7 0l-3-3 5-3 5 3q1-7 6-5 5 4-2 8l4 3-6 4q-7-5-6 3l-4 3Z"/><path fill="#ffc267" d="M2 15 14 22v3z"/>',
  year:'<rect x="3" y="5" rx="4" width="26" height="25" fill="#709b49"/><path d="M3 11h26" stroke="#466c2f" stroke-width="2"/><path d="M9 4v4m14-4v4" stroke="#eee" stroke-width="3" stroke-linecap="round"/><path fill="#fff6d9" d="m16 12 2.2 4.4 5 .8-3.6 3.6.8 5-4.4-2.4-4.4 2.4.8-5-3.6-3.6 5-.8z"/>',
  fire:'<path fill="#068cc0" d="M12 0q12 9 10 14l3-5c8 14 1 22-9 22S-1 22 8 10l1 6q7-7 3-16"/><path fill="#39cefa" d="M16 9c-1 9-10 10-6 18q7 8 13-2 1-6-7-16"/><path fill="#cef5ff" d="M16 19c-9 12 7 12 3 4z"/>',
  options:'<path stroke="#aaa" d="M6 7h20M6 16h20M6 25h20" stroke-width="4" stroke-linecap="round"/>',
  vision:'<path fill="#72cada" d="M0 16Q16-8 32 16 16 40 0 16Z"/><circle cx="16" cy="16" r="8" fill="#275575"/><circle cx="13" cy="13" r="3" fill="#fff"/>',
  variant:'<path d="M3 3h26v26H3z" fill="#ffe6a3"/><path d="M3 3h13v13H3zm13 13h13v13H16z" fill="#9a693c"/>'
};
function icon(name) {
  const span = document.createElement("span");
  span.className = "icon78";
  span.setAttribute("aria-hidden", "true");
  // Artwork is constant. No player or network values enter SVG markup.
  span.innerHTML = '<svg viewBox="0 0 32 32">' + art[name] + '</svg>';
  return span;
}
for (const target of document.querySelectorAll("[data-art]"))
  target.replaceWith(icon(target.dataset.art));
for (const name of ["play", "puzzle", "learn", "year"])
  document.querySelector('.rail77 [data-icon="'+name+'"] svg').replaceWith(icon(name));
for (const avatar of document.querySelectorAll(".avatar78")) avatar.append(window.academyPiece(11));

function board(id, fen, black = false) {
  const root = el(id);
  if (root.dataset.fen === fen && root.dataset.side === (black ? "b" : "w")) return;
  const g = new Chess(fen), frag = document.createDocumentFragment();
  for (let n = 0; n < 64; n++) {
    const i = black ? 63 - n : n;
    const sq = "abcdefgh"[i % 8] + (8 - (i >> 3));
    const tile = document.createElement("span"), piece = g.get(sq);
    tile.dataset.square = sq;
    if (((i >> 3) + i) % 2) tile.className = "night67";
    if (piece) tile.append(window.academyPiece("kqrbnp".indexOf(piece.type) + (piece.color === "w" ? 0 : 6)));
    frag.append(tile);
  }
  root.replaceChildren(frag);
  root.dataset.fen = g.fen();
  root.dataset.side = black ? "b" : "w";
}
const local = key => {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
};
let clock = 600, active = false, queues = [], named = false, player = "";
function setClock(seconds) {
  clock = seconds;
  for (const b of document.querySelectorAll(".clocks78 button"))
    b.setAttribute("aria-pressed", String(+b.dataset.seconds === clock));
  const dailyGuest = clock === 259200 && !signedIn();
  el("start78").textContent = active ? "Return to Game" : dailyGuest ? "Sign In for Daily" : "Start Game";
  el("start78").title = active ? "Return to your current game" : "Casual · " + formatClock(clock, 0);
  el("friend78").title = "Create a private link · " + formatClock(clock, 0);
  recommend();
}
for (const b of document.querySelectorAll(".clocks78 button"))
  b.onclick = () => setClock(+b.dataset.seconds);
el("start78").onclick = () => active ? page("online") : quickStart(clock);
el("friend78").onclick = () => quickStart(clock, true);
el("me78").onclick = () => player ? window.openAcademyPlayer(player) : page("account");

function recommend() {
  const available = queues.filter(q => q.until > Date.now() && (!q.handle || q.handle !== player) &&
    ((!q.rated && q.seconds < 86400) || named));
  const row = available.find(q => q.seconds === clock && !q.inc) || available[0];
  const action = el("recAction78");
  el("recHeading78").textContent = active ? "Current Game" : "Recommended Match";
  el("recName78").textContent = active ? "Play Online" : row?.handle || (row ? "Open search" : "The Raider");
  el("recClock78").textContent = active ? "Return to your game or invitation" :
    row ? [pool(row.seconds,row.inc),row.rated?"Rated":"Casual",formatClock(row.seconds,row.inc)].join(" · ") :
    "Practice against an attacking bot";
  el("recTag78").textContent = active ? "Online" : row ? "In queue" : "Bot · Unrated";
  action.textContent = active ? "Open Game" : row ? "Set Clock" : "Challenge Bot";
  action.onclick = () => {
    if (active) return page("online");
    if (!row) return el("bots78").click();
    if (row.until <= Date.now() || !queues.includes(row)) return recommend();
    prepareSearch(row);
  };
}
window.addEventListener("queueSnapshot", ({detail}) => {
  queues = detail || [];
  if (homeVisible()) recommend();
});
const homeVisible = () => !el("home").classList.contains("hidden") && !window.inMatch;
function training() {
  const drill = local("gm-drills66:" + window.academyLocalProfile);
  const day = Math.floor(Date.now()/86400000);
  el("streak78").querySelector("b").textContent =
    (drill.trained >= day-1 ? Number(drill.streak)||0 : 0) + " Day Streak";
  const [,fen] = bank[day % bank.length];
  board("dailyBoard78", fen, fen.split(" ")[1] === "b");
  el("dailySide78").textContent = "Mate in One · " + (fen.split(" ")[1] === "b" ? "Black" : "White") + " to move";
  const lesson = nextLesson();
  board("lessonBoard78",lesson.fen,lesson.fen.split(" ")[1] === "b");
  el("next78").textContent = lesson.name;
  el("lesson78").querySelector(".face78").textContent = lesson.done ? "Replay Lesson" : "Next Lesson";
  el("lesson78").onclick = lesson.open;
  const puzzle = homePuzzle();
  if (puzzle) {
    board("puzzle78", puzzle.fen, puzzle.fen.split(" ")[1] === "b");
    el("meter78").max = puzzle.total;
    el("meter78").value = puzzle.won;
    el("meter78").title = puzzle.won + " / " + puzzle.total + " mastered";
    el("puzzleTitle78").textContent = puzzle.won ? puzzle.won + " mastered" : "Play to Solve";
    el("solve78").disabled = false;
    el("solve78").onclick = puzzle.open;
  }
}
puzzles().then(training).catch(() => {
  el("solve78").disabled = false;
  el("puzzleTitle78").textContent = "Offline practice";
  board("puzzle78",bank[0][1],true);
  el("solve78").onclick = () => location.assign("puzzle/?id="+bank[0][0]);
});

// Keep server games in this tab only. Fetch moves only for the newest board
// or when opening a row. Never feed a current match to the analysis worker.
const practiceKey = "gm-practice78:" + window.academyLocalProfile;
let practice = local(practiceKey);
if (!Array.isArray(practice)) practice = [];
let online = [], generation = 0, refreshed = 0, gameCache = new Map();
let classic;
function classicGame() {
  if (classic) return classic;
  const g = new Chess();
  for (const move of books[0].line.split(" ")) g.move(move);
  g.header("Event","Paris 1858","White","Paul Morphy","Black","Duke of Brunswick and Count Isouard","Result","1-0");
  return classic = { name:"Morphy · 1858", fen:g.fen(), pgn:g.pgn(), side:"w" };
}
async function readGame(id) {
  if (gameCache.has(id)) return gameCache.get(id);
  const rev = generation;
  const data = await request("read",{id});
  if (rev !== generation || data.id !== id || !["1-0","0-1","1/2-1/2"].includes(data.result) ||
      !data.moves?.length || data.moves.length > 600) throw Error();
  const g = new Chess();
  for (let i=0; i<data.moves.length; i++) {
    if (i && i%16===0) {
      await new Promise(resolve => setTimeout(resolve,0));
      if (rev !== generation || !homeVisible()) throw Error();
    }
    g.move(data.moves[i]);
  }
  g.header("White",data.white,"Black",data.black,"Result",data.result,"Event","Academy",
    "TimeControl", data.seconds>=86400 ? "1/"+data.seconds : data.seconds+"+"+data.inc);
  const entry = {fen:g.fen(),pgn:g.pgn(),side:data.side,name:"vs " + (data.side==="w"?data.black:data.white)};
  gameCache.set(id,entry);
  return entry;
}
function preview(game) {
  board("reviewBoard78",game.fen,game.side==="b");
  el("versus78").textContent = game.name;
  el("review78").onclick = () => window.academyReview(game.pgn, game.side);
}
let expanded = false;
function renderArchive() {
  const list = el("recent78");
  list.replaceChildren();
  const items = [...online,...practice].sort((a,b)=>new Date(b.stamp)-new Date(a.stamp));
  const latest = items[0];
  if (!latest) {
    list.textContent = "Your completed games will appear here.";
  }
  for (const row of items.slice(0,expanded?items.length:5)) {
    const btn = document.createElement("button");
    const game = row.id ? gameCache.get(row.id) : row;
    const side = row.id ? (row.white ? "w":"b") : row.side;
    const date = new Date(row.stamp).toLocaleDateString(undefined,{month:"short",day:"numeric"});
    const title = game?.name || (row.rated ? "Rated" : "Casual") + " · " + (side==="w"?"White":"Black");
    const outcome = row.result==="1/2-1/2" ? "Draw" : (side==="w")===(row.result==="1-0") ? "Win":"Loss";
    for (const text of [title, outcome, date, "Review ›"]) {
      const n = document.createElement("span"); n.textContent = text; btn.append(n);
    }
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        const data = game || await readGame(row.id);
        if (homeVisible() && btn.isConnected) window.academyReview(data.pgn,data.side);
      } catch { el("historyNote78").textContent = "No moves available. Open Play Online to check the result."; }
      finally { btn.disabled=false; }
    };
    list.append(btn);
  }
  if (items.length>5) {
    const toggle = document.createElement("button");
    toggle.textContent = expanded ? "Show fewer" : "Show all recent games";
    toggle.onclick = () => {expanded = !expanded; renderArchive();};
    list.append(toggle);
  }
  if (latest?.id && gameCache.has(latest.id)) preview(gameCache.get(latest.id));
  else if (latest && !latest.id) preview(latest);
  else preview(classicGame());
}
window.addEventListener("practiceFinished", ({detail}) => {
  practice = [detail,...practice].slice(0,20);
  try { localStorage.setItem(practiceKey,JSON.stringify(practice)); } catch {}
});
function identity(name) {
  player = name || "";
  named = signedIn() && !!player;
  el("user78").textContent = player || (signedIn() ? "My Account" : "Guest");
  el("myAccount78").querySelector("span").textContent = player || "My account";
  el("flag78").textContent = "";
}
async function reloadHome(force=false) {
  if (!homeVisible()) return;
  training();
  renderArchive();
  setClock(clock);
  if (!force && Date.now()-refreshed < 30000) return;
  refreshed=Date.now();
  const rev = ++generation;
  try {
    const data = await request("lobby");
    if (rev !== generation || !homeVisible()) {if(rev===generation) refreshed=0;return;}
    active = !!data.active;
    identity(data.name);
    if (player) {
      const name = player;
      window.academyFlags([name]).then(flags=>{
        if (rev===generation && player===name) el("flag78").textContent=flag(flags[name]);
      });
    }
    setClock(clock);
    online = (data.history || []).slice(0,20);
    el("historyNote78").textContent = "";
    renderArchive();
    const latest = online[0];
    if (latest && (!practice.length || new Date(latest.stamp).getTime() >= practice[0].stamp)) {
      try { await readGame(latest.id); } catch { return; }
      if (rev===generation && homeVisible()) renderArchive();
    }
  } catch {
    if (rev===generation) {
      refreshed=0;
      el("historyNote78").textContent = "Online history unavailable.";
    }
  }
}
board("recBoard78",new Chess().fen());
identity();
setClock(clock);
window.addEventListener("visit",({detail})=>{
  if (detail==="online" || detail==="account") refreshed=0;
  if (detail==="home") queueMicrotask(()=>reloadHome());
});
window.addEventListener("identityChanged",()=>{
  ++generation;
  gameCache.clear();
  identity();
  online=[];queues=[];active=false;refreshed=0;
  reloadHome(true);
});
window.addEventListener("online",()=>reloadHome(true));
document.addEventListener("visibilitychange",()=>{ if (!document.hidden) reloadHome(); });
window.addEventListener("pageshow",()=>reloadHome());
setInterval(()=>{if (homeVisible() && !document.hidden) training();},60000);
for (const view of ["vision","captures","variants","year"]) {
  window.addEventListener("visit",async ({detail})=>{
    if(detail!==view)return;
    try {
      const {show} = await import("./games78.js?v=78");
      if (!el(view).classList.contains("hidden")) show(view);
    } catch { el(view).textContent="Practice unavailable. Reload to retry."; }
  });
}
