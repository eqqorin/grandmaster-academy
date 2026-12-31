import { guestDaily } from "./puzzle/guest90.js?v=93";
import {historyRow,showMyFlag} from "./history80.js?v=123";
import {isMatch,savePractice} from "./match-history97.js?v=97";
import { recallQueue,openDrill,recallStatus } from "./training.js?v=123";
import { Chess } from "./assets/chess.mjs";
import { signedIn } from "./account.js?v=220";
import { quickStart, request, prepareSearch } from "./online.js?v=125";
import { clockGroups, formatClock, pool } from "./clocks.js?v=94";
import { homePuzzle, nextLesson } from "./academy.js?v=170";
import { puzzles } from "./library-data.js?v=76";
import { books } from "./books.js?v=65";
import { bank } from "./puzzle/bank.js?v=65";
import { flag,rpc } from "./gallery.js?v=123";

import {mountRoyal124} from "./royal124.js?v=213";

const el = id => (globalThis.academyViews ?? document).getElementById(id);
// The signed-out landing page and guest dashboard keep their existing layout.
if (signedIn()) {
  document.body.classList.add("member94");
  el("weeklyShortcut265").onclick=()=>window.dispatchEvent(new CustomEvent("studyLink265",{detail:"league"}));
  const option = el("mini94"), key = "gm-mini94:" + window.academyLocalProfile;
  try { option.checked = localStorage.getItem(key) === "on"; } catch {}
  const showBoards = () => document.body.classList.toggle("boards94", option.checked);
  showBoards();
  option.onchange = () => {
    showBoards();
    try { localStorage.setItem(key,option.checked ? "on" : "off"); } catch {}
  };
  // Keep DOM and keyboard order aligned with the visual columns.
  el("archive78").after(el("recommend78"));
  el("archive78").before(el("today67"));
  mountRoyal124();
}
const art = {
  play: "M3 6h5m5 0h8M3 18h9m5 0h4M13 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M17 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0",
  bot: "M4 6h16v14H4zM12 6V2m-2 0h4M8 11v2m8-2v2m-6 3h4M1 12v2m22-2v2",
  coach: "M4 3h16v13H4zM7 21l5-5 5 5M8 12l3-4 2 2 3-3",
  friend: "M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21v-1a7 6 0 0 1 14 0v1M20 7v6m-3-3h6",
  puzzle: "M12 2 21 12 12 22 3 12zM12 8l3 4-3 4-3-4z",
  fire:"M5 18 3 6l5 5 4-8 4 8 5-5-2 12H5zm1 3h12",
  options: "M5 11h.1v1H5zm7 0h.1v1H12zm7 0h.1v1H19z",
  vision:"M2 12Q12-3 22 12 12 27 2 12zm14 0a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  variant:"M4 3h6v7H4zm10 0h6v7h-6zM4 14h6v7H4zm10 0h6v7h-6z"
};
function icon(name) {
  const span=document.createElement("span"), ns="http://www.w3.org/2000/svg";
  const svg=document.createElementNS(ns,"svg"), path=document.createElementNS(ns,"path");
  span.className="icon78";
  span.setAttribute("aria-hidden","true");
  svg.setAttribute("viewBox","0 0 24 24");
  path.setAttribute("d",art[name]);
  svg.append(path);span.append(svg);
  return span;
}
for (const target of (globalThis.academyViews ?? document).querySelectorAll("[data-art]")) target.replaceWith(icon(target.dataset.art));
for (const avatar of (globalThis.academyViews ?? document).querySelectorAll(".avatar78")) avatar.append(window.academyPiece(4));

function board(id, fen, black = false) {
  const root = el(id);
  const style = document.body.dataset.pieceStyle || "";
  if (root.dataset.fen === fen && root.dataset.side === (black ? "b" : "w") &&
      root.dataset.pieceStyle === style) return;
  const g = new Chess(fen), frag = document.createDocumentFragment();
  for (let n = 0; n < 64; n++) {
    const i = black ? 63 - n : n;
    const sq = "abcdefgh"[i % 8] + (8 - (i >> 3));
    const tile = document.createElement("span"), piece = g.get(sq);
    tile.dataset.square = sq;
    if (id === "puzzle78" || id === "dailyBoard78" || id === "homePreview184") {
      if (n % 8 === 0) tile.dataset.rank = sq[1];
      if (n >= 56) tile.dataset.file = sq[0];
    }
    if (((i >> 3) + i) % 2) tile.className = "night67";
    if (piece) tile.append(window.academyPiece("kqrbnp".indexOf(piece.type) + (piece.color === "w" ? 0 : 6)));
    frag.append(tile);
  }
  root.replaceChildren(frag);
  root.dataset.fen = g.fen();
  root.dataset.side = black ? "b" : "w";
  root.dataset.pieceStyle = style;
}
const local = key => {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
};
let clock = 600, increment = 0, active = false, queues = [], named = false, player = "";
const times = el("times232"), mode = el("mode232"), expand = el("expand232");
const custom = el("customTime235"), clockForm = el("timeForm235");
const minutes = el("minutes235"), extraSeconds = el("increment235");
function showCustom(show) {
  clockForm.hidden = !show;
  custom.setAttribute("aria-expanded", String(show));
  if (show) {
    minutes.value = clock < 86400 ? clock / 60 : 10;
    extraSeconds.value = increment;
    minutes.focus();
  }
}
function selectClock(seconds, inc) {
  showCustom(false);
  setClock(seconds, inc);
  if (!active && !window.inMatch) window.lobby85?.choose(seconds, inc, false);
}
function applyCustom() {
  if (clockForm.hidden) return true;
  if (!clockForm.reportValidity()) return false;
  selectClock(minutes.valueAsNumber * 60, extraSeconds.valueAsNumber);
  return true;
}
custom.onclick = () => showCustom(clockForm.hidden);
clockForm.onsubmit = event => {
  event.preventDefault();
  if (applyCustom()) custom.focus({preventScroll:true});
};
clockForm.onkeydown = event => {
  if (event.key === "Escape") {
    event.preventDefault();
    showCustom(false);
    custom.focus();
  }
};
// The normal picker never queues on selection unless explicitly enabled for this visit.
let instantCasual = false;
const presets = [];
for(const [label,slots] of Object.entries(clockGroups)){
  const row=document.createElement("div"), title=document.createElement("strong");
  row.className="pace232";
  row.setAttribute("role","group");
  row.setAttribute("aria-label",label);
  title.textContent=label;
  row.append(title);
  for(const [s,i] of slots){
    const button=document.createElement("button");
    button.type="button";
    button.dataset.seconds=s;
    button.dataset.inc=i;
    if(!i && [60,180,300,600].includes(s))button.className="popular232";
    button.textContent=s>=86400?s/86400+"d":s===30?"30s":s/60+(i?"+"+i:"");
    button.title=label+" · "+formatClock(s,i);
    button.setAttribute("aria-label",button.title);
    button.onclick=event=>{
      selectClock(s,i);
      if(event.isTrusted && instantCasual && mode.value==="casual" && s<86400 &&
         signedIn() && !active && !window.inMatch && homeVisible() && navigator.onLine)
        quickStart(s,false,i,false);
    };
    presets.push([button,s,i]);
    row.append(button);
  }
  times.append(row);
}
expand.onclick=()=>{
  const open=times.classList.toggle("expanded232");
  expand.setAttribute("aria-expanded",String(open));
  expand.textContent=open?"Fewer times":"All times";
};
function setClock(seconds,inc=increment) {
  clock = seconds;
  increment = inc;
  for(const [button,s,i] of presets)
    button.setAttribute("aria-pressed",String(s===clock && i===increment));
  const guest = !signedIn(), rated=mode.value==="rated";
  const duration=formatClock(clock,increment);
  el("selection232").textContent=active?"Current game · Continue on this device":pool(clock,increment)+" · "+duration;
  el("start78").textContent = active ? "Return to Game" : guest ? "Sign in to play online" : rated ? "Find rated opponent" : "Find opponent";
  el("start78").title = active ? "Return to your current game" : (rated?"Rated":"Casual")+" · "+duration;
  el("friend78").title = "Private, unrated invitation · " + duration;
  const instant=instantCasual&&!active&&!rated&&!guest;
  times.classList.toggle("instant346",instant);
  if(instant)el("start78").textContent="Find opponent · One-tap on";
  for(const [button,s,i] of presets){
    const label=button.title;
    button.setAttribute("aria-label",instant && s<86400?"Find casual opponent · "+label:label);
  }
  recommend();
}
mode.onchange=()=>setClock(clock);
el("start78").onclick = () => {
  if (active) return page("online");
  if (applyCustom()) quickStart(clock,false,increment,mode.value==="rated");
};
el("friend78").onclick = () => {
  if (applyCustom()) quickStart(clock,true,increment);
};
el("me78").onclick = () => player ? window.openAcademyPlayer(player) : page("account");

function recommend() {
  const available = queues.filter(q => q.until > Date.now() && (!q.handle || q.handle !== player) &&
    ((!q.rated && q.seconds < 86400) || named));
  const row = available.find(q => q.seconds === clock && q.inc===increment && !!q.rated===(mode.value==="rated")) || available[0];
  const action = el("recAction78");
  const name = "Crownforge", style = "Practice with GM Academy’s own chess engine.";
  el("recommend78").dataset.engine124=active||row?"":"crownforge";
  el("recHeading78").textContent = active ? "Current Game" : row?"Opponent spotlight":"Practice";
  el("recName78").textContent = active ? "Play Online" : row?.handle || (row ? "Open search" : name);
  el("recClock78").textContent = active ? "Return to your game or invitation" :
    row ? [pool(row.seconds,row.inc),row.rated?"Rated":"Casual",formatClock(row.seconds,row.inc)].join(" · ") :
    style;
  el("recTag78").textContent = active ? "Online" : row ? "In queue" : "Unrated";
  action.textContent = active ? "Open Game" : row ? "Set Clock" : "Play Crownforge";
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
const range = el("range79"), difficultyKey = "gm-level79:"+window.academyLocalProfile;
const personal = new Option("My games","mine");
range.prepend(personal);
const fallbackLevel = () => {
  try {const n=localStorage.getItem(difficultyKey); if([...range.options].some(o=>o.value===n && n!=="mine"))return n;} catch {}
  return "auto";
};
range.value = fallbackLevel();
range.onchange = () => {
  if (range.value!=="mine") try {localStorage.setItem(difficultyKey,range.value);} catch {}
  training();
};
window.addEventListener("reviewCardsChanged",()=>{
  if(homeVisible())training();
});
let loadingDaily=false,dailyLoaded=0;
async function dailyPreview(){
  if(loadingDaily||window.inMatch||(Math.floor(dailyLoaded/86400000)===Math.floor(Date.now()/86400000) && Date.now()-dailyLoaded<300000))return;
  loadingDaily=true;
  const label=el("dailySide78");
  try{
    const s=signedIn()?await rpc("academy_challenge",{}):
      guestDaily();
    const position=new Chess(s.fen);
    for(const move of s.path)position.move(move);
    board("dailyBoard78",position.fen(),s.fen.split(" ")[1]==="b");
    label.textContent=(s.done?"Complete":position.turn()==="b"?"Black to move":"White to move")+(s.rating?" · Challenge Elo "+s.rating:" · Practice");
    if(s.ordinal>1)label.textContent="Puzzle "+s.ordinal+" · "+label.textContent;
    dailyLoaded=Date.now();
  } catch {
    label.textContent="Reconnect to load your challenge";
  } finally {loadingDaily=false;}
}
function training() {
  const drill = local("gm-drills66:" + window.academyLocalProfile);
  const day = Math.floor(Date.now()/86400000);
  const streak=drill.trained>=day-1 ? Number(drill.streak)||0 : 0;
  el("streak78").querySelector("b").textContent = streak ? streak+"-day streak" : "Start a streak";
  if(homeVisible()) dailyPreview();
  const lesson = window.academyGuide84?.() || nextLesson();
  board("lessonBoard78",lesson.fen,lesson.fen.split(" ")[1] === "b");
  el("next78").textContent = lesson.name;
  el("lesson78").querySelector(".face78").textContent = lesson.done ? "Replay lesson" : "Next lesson";
  el("lesson78").onclick = lesson.open;
  const todo = recallQueue(), c=todo[0];
  personal.disabled = personal.hidden = !c;
  if (!c && range.value==="mine") range.value=fallbackLevel();
  const personalMode = c && range.value==="mine";
  const note=el("return79");
  note.textContent=recallStatus();
  note.hidden=!note.textContent;
  const puzzle = personalMode ? c : homePuzzle(Number(range.value)||window.academyHome84?.rating||undefined);
  if (!puzzle) return;
  const black=puzzle.fen.split(" ")[1]==="b";
  board("puzzle78",puzzle.fen,black);
  const side=(black?"Black":"White")+" to move";
  el("focusTitle79").textContent = personalMode ? "Review my games" : "Find the move";
  const details = personalMode ? (c.solved?"Recall · ":"Move "+c.fen.split(" ")[5]+" · ")+side :
    side+" · "+puzzle.rating;
  el("puzzleTitle78").textContent=details;
  el("solve78").querySelector(".face78").textContent=personalMode?"Retry":"Solve";
  el("solve78").disabled = false;
  el("solve78").onclick = personalMode ? ()=>openDrill(c) : puzzle.open;
}
puzzles().then(training).catch(() => {
  el("solve78").disabled = false;
  el("puzzleTitle78").textContent = "Offline practice";
  board("puzzle78",bank[0][1],true);
  el("solve78").onclick = () => location.assign("puzzle/?id="+bank[0][0]);
});

// Keep server games in this tab only. Fetch moves only for the newest board
// or when opening a row. Never feed a current match to the analysis worker.
el("import78").onclick = () => {
  if (window.inMatch) return;
  const archive = el("practice97");
  archive.open = true;
  page("journal84");
  requestAnimationFrame(() => {
    if (!el("journal84").classList.contains("hidden")) {
      archive.querySelector("summary").focus({preventScroll:true});
      archive.scrollIntoView({block:"start"});
    }
  });
};
let online = [], generation = 0, refreshed = 0, gameCache = new Map();
let classic;
function classicGame() {
  if (classic) return classic;
  const g = new Chess();
  for (const move of books[0].line.split(" ")) g.move(move);
  g.header("Event","Paris 1858","White","Paul Morphy","Black","Duke of Brunswick and Count Isouard","Result","1-0");
  return classic = { name:"Morphy · 1858", fen:g.fen(), pgn:g.pgn(), side:"w" };
}
async function readGame(id, rated) {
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
  const entry = {id, rated:data.rated ?? rated, fen:g.fen(),pgn:g.pgn(),side:data.side,name:"vs " + (data.side==="w"?data.black:data.white)};
  gameCache.set(id,entry);
  return entry;
}
function reviewMatch(game) {
  window.academyReview(game.pgn, game.side, game.rated===false?game.id:undefined,game.id);
}
function preview(game) {
  board("reviewBoard78",game.fen,game.side==="b");
  el("versus78").textContent = game.name;
  el("review78").onclick = () => reviewMatch(game);
}
let expanded = false, ownFlag;
function renderArchive() {
  const list = el("recent78");
  list.replaceChildren();
  const items = online;
  const latest = items[0];
  if (!latest) {
    list.textContent = signedIn() ? "Your completed casual and rated matches will appear here." :
      "Sign in to see your casual and rated matches.";
  }
  for (const row of items.slice(0,expanded?items.length:3)) {
    const game = gameCache.get(row.id);
    const group = historyRow(row,player,game), btn=group.querySelector(".historyOpen88");
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        const data = game || await readGame(row.id, row.rated);
        if (homeVisible() && btn.isConnected) reviewMatch(data);
      } catch { el("historyNote78").textContent = "No moves available. Open Play Online to check the result."; }
      finally { btn.disabled=false; }
    };
    list.append(group);
  }
  if (items.length>3) {
    const toggle = document.createElement("button");
    toggle.textContent = expanded ? "Show fewer" : "Show all recent games";
    toggle.onclick = () => {expanded = !expanded; renderArchive();};
    list.append(toggle);
  }
  if(player && ownFlag) showMyFlag(list,player,ownFlag);
  if (latest?.id && gameCache.has(latest.id)) preview(gameCache.get(latest.id));
  else preview(classicGame());
}
window.addEventListener("practiceFinished", ({detail}) => savePractice(detail));
function identity(name) {
  player = name || "";
  ownFlag = undefined;
  named = signedIn() && !!player;
  el("user78").textContent = player || (signedIn() ? "My Account" : "Guest");
  el("myAccount78").querySelector("span").textContent = player || "My account";
  el("flag78").textContent = "";
  el("elo94").hidden = true;
}
// An installed app can reopen at its start URL in a fresh tab without
// sessionStorage. Only consider the first Home load, never a later visit.
const launchOwner327 = window.academyLocalProfile;
const plainHome327 = () => !location.search && !location.hash && homeVisible();
let resume327 = plainHome327() && signedIn() && (
  navigator.standalone === true || window.matchMedia?.("(display-mode: standalone)")?.matches ||
  window.quickMemberReload === true || performance.getEntriesByType?.("navigation")?.[0]?.type === "reload"
);
window.addEventListener("visit",({detail})=>{if(detail!=="home")resume327=false;});
window.addEventListener("identityChanged",()=>{resume327=false;});
async function recover327(data,rev) {
  const current=()=>rev===generation && data===window.academyHome84 && plainHome327() &&
    signedIn() && launchOwner327===window.academyLocalProfile && !document.querySelector("dialog[open]");
  if(!resume327 || !current())return;
  resume327=false;
  const id=data.active;
  if(!id)return;
  // The lobby also lists searches and reserved seats. A read cannot join
  // an invitation. The online client fetches its own latest position.
  try {
    const match=await request("read",{id});
    if(current() && match.id===id && !match.result && match.waiting===false &&
       !match.invited && ["w","b"].includes(match.side) && match.seconds>0 &&
       match.seconds<86400 && Array.isArray(match.moves)) page("online");
  } catch { /* The visible Return to Game control remains available. */ }
}
async function reloadHome(force=false) {
  if (!homeVisible()) return;
  training();
  renderArchive();
  setClock(clock);
  if (!force && Date.now()-refreshed < 30000) return;
  refreshed=Date.now();
  if(!signedIn()){
    el("historyNote78").textContent="";
    return;
  }
  const rev = ++generation;
  el("recent78").setAttribute("aria-busy",String(!online.length));
  try {
    const data = await request("lobby");
    if (rev !== generation || !homeVisible()) {if(rev===generation) refreshed=0;return;}
    active = !!data.active;
    identity(data.name);
    if (named && Number.isFinite(data.rating) && data.rating>0) {
      el("elo94").textContent = data.rating + " Elo";
      el("elo94").hidden = false;
    }
    window.academyHome84=data;
    window.dispatchEvent(new CustomEvent("home84",{detail:data}));
    void recover327(data,rev);
    // A restored match takes priority over the home archive and player flags.
    if(!homeVisible()){refreshed=0;return;}
    training();
    if (player) {
      const name = player;
      window.academyFlags([name]).then(flags=>{
        if (rev===generation && player===name) {
          ownFlag=flags[name];
          el("flag78").replaceChildren(flag(ownFlag));
          showMyFlag(el("recent78"),name,ownFlag);
        }
      });
    }
    setClock(clock);
    el("recent78").removeAttribute("aria-busy");
    online = (data.history || []).filter(isMatch).slice(0,20);
    el("historyNote78").textContent = "";
    renderArchive();
    const latest = online[0];
    if (latest) {
      try { await readGame(latest.id, latest.rated); } catch { return; }
      if (rev===generation && homeVisible()) renderArchive();
    }
  } catch {
    if (rev===generation) {
      refreshed=0;
      el("historyNote78").textContent = "Online history unavailable.";
    }
  } finally {if(rev===generation)el("recent78").removeAttribute("aria-busy");}
}
board("homePreview184",new Chess().fen());
board("recBoard78",new Chess().fen());
// Settings can change while the Home view is detached. Preserve each preview's
// position and orientation, and leave player photos intact.
window.addEventListener("save85", () => {
  if (el("homePreview184").dataset.pieceStyle === (document.body.dataset.pieceStyle || "")) return;
  const home = el("home");
  for (const preview of home.querySelectorAll(".wood78[data-fen]"))
    board(preview.id, preview.dataset.fen, preview.dataset.side === "b");
  for (const piece of home.querySelectorAll(".avatar78 > svg"))
    piece.replaceWith(window.academyPiece(4));
});
identity();
const clubEntry=el("dashboard62").querySelector('.links78 [data-go="online"]');
if (clubEntry && signedIn()) {
  // Replace the shortcut without inheriting its router listener. All modes is also in the lobby.
  const trigger=clubEntry.cloneNode(true);
  trigger.removeAttribute("data-go");
  trigger.id="clubEntry346";
  trigger.title="Open searches and private challenges";
  trigger.setAttribute("aria-haspopup","dialog");
  trigger.lastChild.textContent="Lobby";
  clubEntry.replaceWith(trigger);
  trigger.onclick=async()=>{
    if(active || window.inMatch)return page("online");
    if(!navigator.onLine)return page("online");
    const owner=window.academyLocalProfile;
    trigger.disabled=true;
    try {
      const {openClub}=await import("./club346.js");
      if(!homeVisible()||owner!==window.academyLocalProfile||!signedIn())return;
      openClub({el, rpc, quickStart, formatClock, pool,
        state:()=>({active,player,named,clock,increment,instantCasual}),
        toggle:value=>{
          instantCasual=value;
          setClock(clock);
        }
      });
    } catch {
      if(homeVisible() && signedIn() && owner===window.academyLocalProfile)page("online");
    } finally { trigger.disabled=false; }
  };
}
setClock(clock);
window.addEventListener("visit",({detail})=>{
  if (detail==="online" || detail==="account") refreshed=0;
  if (detail==="home") queueMicrotask(()=>reloadHome());
});
window.addEventListener("identityChanged",()=>{
  instantCasual=false;
  ++generation;
  gameCache.clear();
  identity();
  online=[];queues=[];active=false;refreshed=0;expanded=false;
  renderArchive();
  reloadHome(true);
});
window.addEventListener("archiveLive286",({detail})=>{
 if(homeVisible()&&detail.changed.includes("game"))renderArchive();
});
window.addEventListener("progressLive286",()=>{
 if(homeVisible()){training();recommend()}
});
window.addEventListener("online",()=>reloadHome(true));
// Returning from a different device must bypass the home archive throttle.
function checkReturn280(){
  if(!document.hidden&&homeVisible()&&signedIn()&&Date.now()-refreshed>1000)reloadHome(true);
}
document.addEventListener("visibilitychange",checkReturn280);
window.addEventListener("focus",checkReturn280);
window.addEventListener("pageshow",e=>{if(e.persisted)checkReturn280()});
window.addEventListener("pageshow",()=>reloadHome());
window.addEventListener("academyReady",()=>reloadHome());
window.addEventListener("puzzleReady97",()=>{if(homeVisible())training();});
setInterval(()=>{if (homeVisible() && !document.hidden && !window.inMatch && !window.academyEco) {training();recommend();}},60000);
for (const view of ["vision","variants"]) {
  window.addEventListener("visit",async ({detail})=>{
    if(detail!==view)return;
    try {
      const {show} = await import("./games78.js?v=284");
      if (!el(view).classList.contains("hidden")) show(view);
    } catch { el(view).textContent="Practice unavailable. Reload to retry."; }
  });
}

if(el('saved280') && window.academyLocalProfile && window.academyLocalProfile!=='guest'){
 Promise.all([import('./handoff280.js?v=284'),import('./account.js?v=220'),import('./config.js?v=warm1')]).then(([m,a,config])=>{
  const owner=window.academyLocalProfile;
  m.installHandoff({project:config.project,publishable:config.publishable,call:a.board280,owner,el,active:()=>signedIn()&&owner===window.academyLocalProfile});
 }).catch(()=>{});
}
