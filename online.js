import { mountHeader } from "./match-header-mh.js";
import {showPlayer,showLeaders,showHistory} from "./lobby.js?v=123";
import { liveInput } from "./live-input.js?v=196";
import {importSeat,openUpdate,movePipe} from "./live-stream.js?v=196";
import {shareCard} from "./training.js?v=123";
import {setupContact} from "./contact.js?v=123";
import {monitor,clockFilter} from "./speed196.js";
import {clockGroups,pool,setupClocks,formatClock} from "./clocks.js?v=94";
import {premoves} from "./premove.js?v=139";
import {analysisTree} from "./score-lines.js";
import { Chess } from "./assets/chess.mjs";
import { access, currentAccess, signedIn } from "./account.js?v=220";
import { project, publishable } from "./config.js?v=warm1";
import {createMatchConnection} from "./connection146.js";
import {createReadDeadline} from "./read-deadline178.js";

const endpoint = project + "/functions/v1/academy-public";
// Co-locate the match handler with its database for the auth, budget and game calls.
const matchEndpoint = endpoint + "?forceFunctionRegion=us-east-1";
const pipe = movePipe(matchEndpoint.replace("https:", "wss:"));
let seat = null, signalWait = null;
const matchOps = new Set(["lobby", "queue", "friend", "join", "read", "move",
  "rematch", "cancel", "resign", "offer", "accept", "decline"]);
const el = (id) => (globalThis.academyViews ?? document).getElementById(id);
function status(text) {
  el("netState").textContent = text;
  el("netState").classList.toggle("ready79", text === "Ready to play.");
  el("reconnect").hidden = !el("lobby").hidden && (text === "Ready to play." || text === "Connecting…");
}
function displayCounts() {
  const counts = el("communityCounts"), value = el("royalOnline").textContent;
  window.dispatchEvent(new Event("academyCounts"));
  counts.hidden = value === "—";
  counts.textContent = value+" online";
  counts.title = el("royalMatches").textContent+" live games · "+el("royalGames").textContent+" completed";
}
const sideName = (s) => (s === "w" ? "White" : "Black");
const piece = {
  p: "pawn",
  r: "rook",
  n: "knight",
  b: "bishop",
  k: "king",
  q: "queen",
};
const code = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
let scrollMovesFrame, runningOp,
  queued,
  game,
  board,
  selected = "",
  choices = [],
  previewMove = "",
  preview = null,
  displayedAt = 0,
  heartbeat,
  joinTimeout,
  socket,
  lobbyRetry = false,
  refreshDue = false,
  hintedVersion = 0,
  pendingRead = null,
  flight = 0,
  lastHeartbeat = 0,
  nextSocketAt = 0,
  reconnectDelay = 1000,
  lastHintRead = -Infinity,
  previewAt = 0,
  notation = [],
  confirmedMoves = [],
  lastBrilliant = "",
  lastPlayed = null,
  busy = false,
  visible = false,
  epoch = 0,
  online = false;
const chat=setupContact(request);
const clocks=setupClocks(id=>run("read",{id}),()=>run("lobby"));
window.lobby85={selection:clocks.selection,choose:clocks.choose,read:id=>run("read",{id}),openNotification};
const pre=premoves(el("liveBoard"));
const live = () => game && !game.result && !game.waiting;
const liveRoot = el("liveBoard");
let allowPremovesMH=true;
const headerMH=el("boardPanel").querySelector("#liveBoard") ? mountHeader(el("boardPanel"),el,pool,async id=>{
  const token=await access();
  if(!token||game?.id!==id||!live())return null;
  const res=await fetch(project+"/rest/v1/rpc/match_preview_mh",{
    method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000),
    headers:{apikey:publishable,Authorization:"Bearer "+token,"Content-Type":"application/json"},
    body:JSON.stringify({match_id:id})
  });
  return res.ok?res.json():null;
},enabled=>{
  allowPremovesMH=enabled;
  if(!enabled){pre.clear();pre.waiting(false)}
  if(live())paint();
}) : null;
const connection=createMatchConnection();
const poll=createReadDeadline();
const speed=monitor(),adjustClock=clockFilter();
let recoveryAt=null,materialFrame=0,replyAt=null,recoveryGeneration=0;
const socketRetry=createReadDeadline();
function audioMode(match){
  window.academySound?.setFast?.(!!match&&['Bullet','Blitz'].includes(pool(match.seconds,match.inc||0)));
}
function inputBlocked(){return connection.blocked(game?.id,navigator.onLine!==false)}
function updateConnection(){
  syncMatchBar();
  const panel=el("matchConnection146");
  if(!panel)return;
  const next=connection.describe(game?.id,{reachable:navigator.onLine!==false,stream:online,
    preview:!!preview,waiting:!!game?.waiting,result:!!game?.result});
  if(!game)headerMH?.render(null);
  headerMH?.updateStatus(next);
  const hidden=!game||!!game.waiting||!!game.result;
  if(panel.hidden!==hidden)panel.hidden=hidden;
  if(panel.dataset.state!==next.state){
    panel.dataset.state=next.state;
    connection301(el("myName"),next.text || "Connection unknown",next.state);
  }
  const label=el("connectionMode146"),detail=el("connectionDetail146");
  if(label.textContent!==next.text)label.textContent=next.text;
  if(detail.textContent!==next.details)detail.textContent=next.details;
  const blocked=!!live()&&inputBlocked();
  if(liveRoot.getAttribute("aria-disabled")!==String(blocked))liveRoot.setAttribute("aria-disabled",String(blocked));
  if(liveRoot.getAttribute("aria-busy")!==String(blocked))liveRoot.setAttribute("aria-busy",String(blocked));
}
function restrictUntilSnapshot(){
  if(!live())return;
  recoveryGeneration++;
  recoveryAt??=performance.now();
  connection.requireSnapshot(game.id);cancelPickup();cancelSelection();updateConnection();
}
// The waiting room outlives individual polls. A stale import must never
// attach a puzzle to another search or to a game that already started.
let practice99;
function disposePractice99() {
  const previous = practice99;
  practice99 = null;
  previous?.remove?.();
}
function publicSearch99(g) {
  return g?.waiting && !g.invited && !g.result && g.kind === "queue" && g.seconds < 86400;
}
// A confirmed public queue stays on the existing socket/read path while
// the player visits another Academy section. No second join, timer or clock.
function trackingSearch(){
  return !!(game?.waiting && game.kind==="queue" && !game.result && !game.invited);
}
const queueButton=document.createElement("button"),pairedNote=document.createElement("div");
queueButton.type="button";
queueButton.id="search124";
pairedNote.id="paired124";
pairedNote.setAttribute("role","status");
queueButton.hidden=pairedNote.hidden=true;
document.body.append(queueButton,pairedNote);
queueButton.onclick=()=>{if(!window.inMatch)page("online");};
let uncertainSearch=false;
function searchBadge(){
  queueButton.hidden=visible||(!trackingSearch()&&!uncertainSearch);
  if(uncertainSearch&&!visible){queueButton.textContent="Check search · Return to Play";return;}
  if(!queueButton.hidden)queueButton.textContent=(navigator.onLine?"Searching":"Reconnecting")+" · "+formatClock(game.seconds,game.inc)+"  ·  Return to Play";
}
let noteTimer;
function foundNotice(text){
  clearTimeout(noteTimer);
  pairedNote.hidden=false;
  pairedNote.textContent=text;
  noteTimer=setTimeout(()=>pairedNote.hidden=true,2600);
}
function openLichess() {
  if (!window.inMatch && signedIn()) location.assign("/lichess.html");
}
for (const id of ["lichessLobby","lichessSettings"]) el(id)?.addEventListener("click", () => {
  if (!signedIn()) return page("account");
  if (queued || trackingSearch() || uncertainSearch || (game && !game.result) ||
      window.inMatch || (busy && runningOp !== "lobby")) {
    page("online");
    status("Finish your game or cancel the Academy search before switching to Lichess.");
    return;
  }
  openLichess();
});
let botOffer, lobbyRating;
function clearBotOffer() {
  clearTimeout(botOffer?.timer);
  botOffer?.button?.remove();
  botOffer?.external?.remove();
  botOffer = null;
}
function offerCrownforge(actions) {
  if (botOffer?.id === game.id) return;
  clearBotOffer();
  const offer = botOffer = {id:game.id};
  const current = () => botOffer === offer && game?.id === offer.id &&
    publicSearch99(game) && !window.inMatch;
  offer.timer = setTimeout(() => {
    if (!current()) return;
    if (signedIn()) offer.external = button(actions, "Switch to Lichess · Casual", () => {
      if (!visible || !current() || queued || (busy && runningOp !== "read")) return;
      run("cancel", {id:game.id, version:game.version}, false, openLichess);
    });
    const elo = lobbyRating || window.academyHome84?.rating || 1200;
    const level = Math.min(2600, Math.max(400, Math.round(elo / 200) * 200));
    offer.button = button(actions, "Play Crownforge · ~" + level + " Elo · Casual", () => {
      if (!visible || !current() || queued || (busy && runningOp !== "read")) return;
      const start = window.prepareCrownforge230?.(level);
      if (!start) return;
      offer.button.disabled = true;
      // Keep the callback local, including when a read is in flight.
      run("cancel", {id:game.id, version:game.version}, false, start);
    });
  }, 12000);
}
function offerPractice99(actions) {
  if (practice99 || runningOp === "cancel" || queued?.op === "cancel") return;
  const search = practice99 = { id:game.id };
  const current = () => visible && !window.inMatch && practice99 === search &&
    game?.id === search.id && publicSearch99(game);
  import("./queue99.js?v=125").then(({ mountQueue99 }) => {
    if (current()) search.remove = mountQueue99(actions, current, game);
  }).catch(() => { if (practice99 === search) disposePractice99(); });
}
window.addEventListener("offline", disposePractice99);
window.addEventListener("offline",searchBadge);
window.addEventListener("pagehide", disposePractice99);
window.addEventListener("liveStart", disposePractice99);
const cancelPickup = liveInput(liveRoot, {press:pressSquare, release:releaseSquare, cancel:cancelSelection});
const idFrom = (text) => text.trim().split("#play=").at(-1);
function guestKey() {
  let key = localStorage.getItem("gm-private-player");
  if (!key) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
    localStorage.setItem("gm-private-player", key);
  }
  return key;
}
function button(parent, text, fn) {
  const b = document.createElement("button");
  b.textContent = text;
  b.onclick = fn;
  parent.append(b);
  return b;
}
// Keep the same buttons mounted during live polls and ordinary moves.
function matchBar(actions, state, act) {
  const finished = !!state.result;
  const bar = document.createElement("div");
  bar.className = "matchBar";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Match controls");
  actions.prepend(bar);

  function control(label, kind, handler) {
    const node = button(bar, label, handler || null);
    node.type = "button";
    node.dataset.control = kind;
    node.disabled = !handler;
    if (handler) node.dataset.matchWrite = "";
    return node;
  }

  control("Resign", "resign", finished ? null : () => {
    if (confirm("Resign this game?")) act("resign");
  });
  if (!finished && state.offer === "received") {
    control("Accept draw", "accept", () => act("accept"));
    control("Decline draw", "decline", () => act("decline"));
  } else {
    if (!finished && state.offer === "sent")
      control("Withdraw draw", "withdraw", () => act("decline"));
    else control("Offer draw", "draw", finished ? null : () => act("offer"));
    control("Rematch", "rematch", finished ? () => act("rematch") : null);
  }
  const settings = button(bar, "Settings", null);
  settings.type = "button";
  settings.dataset.appearance233 = "";
  settings.title = "Board, pieces and sound";
  syncMatchBar();
}

function syncMatchBar() {
  const locked = navigator.onLine === false || (live() && inputBlocked()) ||
    !!queued || (busy && runningOp !== "read");
  for (const node of el("gameActions")?.querySelectorAll("[data-match-write]") || []) {
    if (node.disabled !== !!locked) node.disabled = !!locked;
  }
}

export async function request(op, args = {}, controller = new AbortController()) {
  const token = (op === "move" && currentAccess()) || await access(),
    headers = { apikey: publishable, "Content-Type": "application/json" };
  if (!token) throw Error("Sign in to continue.");
  headers.Authorization = "Bearer " + token;
  const timer = setTimeout(() => controller.abort(), op==="move"?5000:14000);
  try {
    const target = ["realm","kingdom"].includes(op) ? project+"/functions/v1/academy-kingdom"
      : matchOps.has(op) ? matchEndpoint : endpoint;
    const body = {
      op, ...args,
      ...(["read","join","queue"].includes(op) ? {stream:73} : {}),
      ...(op==="kingdom" ? {guest:guestKey()} : {}),
    };
    const fast = op === "move" && pipe.send(body,token);
    if (fast) return await fast;
    const result = await fetch(target, {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      priority: op==="move" || (op==="contact" && args.task==="chat_send") ? "high" : "auto",
      headers,
      signal: controller.signal,
      body: JSON.stringify(body),
    });
    const data = await result.json();
    if (!result.ok) {
      const error = Error(
        data.error === "Development access required"
          ? "Multiplayer is in private testing. Open the development server to play."
          : data.error || "Online service unavailable",
      );
      error.unconfirmed = result.status >= 500;
      throw error;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}
// Server-sealed updates can replace a snapshot. All other signals are hints.
function releaseSeat() {
  seat = null;
  pipe.close();
}
function bindSeat(next) {
  const pair = next.stream73;
  delete next.stream73;
  if (next.id !== seat?.id || next.side !== seat?.side || next.result || next.waiting)
    releaseSeat();
  if (!pair || next.result || next.waiting || next.seconds >= 86400 || seat) return;
  const current = seat = {id:next.id,side:next.side,keys:importSeat(pair).catch(()=>null)};
  current.keys.then(keys=>{
    if (current !== seat) return;
    if (keys) pipe.warm(next.id);
    else releaseSeat();
  });
}
function hint(version) {
  if ((!visible && !trackingSearch()) || !game || game.result || version <= game.version) return;
  hintedVersion = Math.max(hintedVersion,version);
  if (!busy) readHint();
}
async function receiveChange(ws, packet) {
  const current = seat, prior = game;
  if(inputBlocked())return hint(packet.v);
  // A very fast reply can beat our own commit to this socket. Keep at most
  // one seat payload on the in-flight request, never a speculative board.
  // A gap, error or failed verification still uses the normal read path.
  if (current && signalWait?.op === "move" && signalWait.id === prior.id &&
      packet.v === prior.version + 2 && typeof packet[prior.side] === "string" &&
      packet[prior.side].length <= 3072) {
    signalWait.follow = {ws, v:packet.v, [prior.side]:packet[prior.side]};
    return hint(packet.v);
  }
  if (!current || !packet[prior.side] || packet.v !== prior.version + 1)
    return hint(packet.v);
  let next;
  try { next = await openUpdate(await current.keys,packet,prior); } catch {}
  if (ws !== socket || seat !== current || !visible || game?.id !== prior.id ||
      game.result || packet.v <= game.version) return;
  if (inputBlocked() || !next || game.version !== prior.version) return hint(packet.v);
  if (busy) {
    // A verified database commit can arrive before the move acknowledgement.
    // Only resolve the same move. A simultaneous draw offer needs a fresh read.
    if (signalWait && signalWait.id === next.id &&
        (signalWait.op === "read" || (next.moves.length === prior.moves.length+1 &&
          signalWait.move === next.moves.at(-1)))) signalWait.resolve(next);
    else hint(packet.v);
    return;
  }
  try {
    const prepared = showGame(next,0);
    if (live() && board.turn() === game.side) {
      const reply = prepared || takeReply();
      if (reply) { sendMove(reply); return; }
    }
    schedule();
  } catch { disposePractice99(); schedule(0); }
}
function disconnect() {
  socketRetry.cancel();
  clearInterval(heartbeat);
  clearTimeout(joinTimeout);
  poll.cancel();
  const old = socket;
  socket = null;
  refreshDue = false;
  hintedVersion = 0;
  lastHintRead = -Infinity;
  old?.close();
  online = false;
}
function retrySocket(id){
  if(game?.id!==id || game.result || navigator.onLine===false)return;
  const delay=reconnectDelay;
  nextSocketAt=performance.now()+delay;
  reconnectDelay=Math.min(delay*2,30000);
  socketRetry.schedule(delay,()=>{
    if(game?.id!==id || game.result || navigator.onLine===false || (!visible&&!trackingSearch()))return;
    watch(id,true);
  },{key:id});
}
function watch(id,retrying=false) {
  // Transport retries must not cancel a pending HTTP reconciliation.
  if(!retrying)disconnect();
  const channel = "realtime:academy:" + id;
  let ws;
  try { ws = socket = new WebSocket(
    project.replace("https:", "wss:") +
      "/realtime/v1/websocket?apikey=" +
      encodeURIComponent(publishable) +
      "&vsn=1.0.0",
  ); } catch {
    online=false;
    retrySocket(id);
    return;
  }
  let counter = 0, joinRef;
  const send = (topic, event, payload) => {
    const ref=String(++counter);
    ws.send(JSON.stringify({ topic, event, payload, ref }));
    return ref;
  };
  // A half-open socket or unacknowledged subscription cannot strand the stream.
  joinTimeout=setTimeout(()=>{if(ws===socket&&!online)ws.close();},8000);
  ws.onopen = () => {
    if (ws !== socket) return;
    joinRef=send(channel, "phx_join", {
      config: {
        broadcast: { ack: false, self: false },
        presence: { enabled: false },
        postgres_changes: [],
        private: false,
      },
    });
    lastHeartbeat = performance.now();
    heartbeat = setInterval(() => {
      if (performance.now() - lastHeartbeat > 22000) {
        ws.close();
      } else if (ws.readyState === 1) send("phoenix", "heartbeat", {});
    }, 10000);
  };
  ws.onmessage = (e) => {
    if (ws !== socket) return;
    let packet;
    try {
      packet = JSON.parse(e.data);
    } catch {
      return;
    }
    if (packet?.event === "phx_reply" && packet.payload?.status === "ok" &&
        (packet.topic === "phoenix" || packet.topic === channel))
      lastHeartbeat = performance.now();
    if (packet?.topic !== channel || !packet.payload || game?.id !== id) return;
    if (!online && packet.event === "phx_reply" && joinRef && packet.ref === joinRef) {
      if(packet.payload.status!=="ok"){ws.close();return;}
      clearTimeout(joinTimeout);
      online = true;
      updateConnection();
      reconnectDelay = 1000;
      // Catch changes between the original snapshot and joining the channel.
      if (busy) refreshDue = true;
      else schedule(0);
    }
    if (packet.event === "phx_error" || packet.event === "phx_close") ws.close();
    const v = packet.payload.payload?.v;
    if (packet.event === "broadcast" && packet.payload.event === "changed" &&
        Number.isSafeInteger(v) && v > game.version) {
      receiveChange(ws,packet.payload.payload);
    }
  };
  ws.onclose = () => {
    if (ws === socket) {
      socket=null;
      clearInterval(heartbeat);
      clearTimeout(joinTimeout);
      const lostStream=online;
      online = false;
      updateConnection();
      // A failed first join already has a polling deadline. Once a live
      // channel drops, retry it independently of the authoritative read.
      if(lostStream || retrying)retrySocket(id);
      else {
        nextSocketAt=performance.now()+reconnectDelay;
        reconnectDelay=Math.min(reconnectDelay*2,30000);
      }
      if(lostStream && live() && visible){
        restrictUntilSnapshot();
        if(navigator.onLine!==false){
          status("Reconnecting…");
          run("read",{id},true);
        }
      }else if(navigator.onLine!==false)schedule(game?.seconds >= 86400 ? 1500 : 750);
    }
  };
}
// A public channel can request a refresh, never select a move or advance the clock.
// Coalesce repeated hints. A normal reply starts immediately, without a fixed debounce.
function readHint() {
  schedule(Math.max(0, lastHintRead + 450 - performance.now()));
}
function interval() {
  if (game?.seconds >= 86400) return 60000;
  // Keep queue matching and disconnected recovery responsive. Only stretch
  // periodic reads after joining this game and receiving recent acknowledgments.
  if (!visible || !live()) return online ? 4000 : 1200;
  const turn = board.turn(), waiting = turn !== game.side;
  const now = performance.now();
  if (inputBlocked()) return 1000;
  if (!online || now - lastHeartbeat > 15000) return waiting && game.seconds<600 ? 650 : waiting ? 900 : 1200;
  if (document.hidden) return 30000; // visibilitychange requests an immediate snapshot
  const remaining = (turn === "w" ? game.white_ms : game.black_ms) - (now - displayedAt);
  const delay = waiting ? 5000 : 12000;
  if (seat?.id !== game.id || !(remaining > 30000 + delay * 1.1))
    return waiting ? 2200 : 4000;
  // Spread periodic reads after a busy tournament or reconnect. Move notices,
  // gaps, flag falls and retries have their own immediate recovery paths.
  return delay + Math.floor(Math.random() * delay * 0.1);
}
function schedule(delay) {
  if ((!visible && !trackingSearch()) || !game || game.result) {poll.cancel();return;}
  // Browser reachability is a hint. Pause only periodic checks, never an
  // explicit read triggered by a lost acknowledgement or a reconnect.
  const periodic = delay === undefined;
  if (periodic && navigator.onLine === false) return;
  const id=game.id, generation=epoch;
  poll.schedule(delay ?? interval(),()=>{
    if(id!==game?.id||generation!==epoch||game.result||(!visible&&!trackingSearch()))return;
    if (periodic && navigator.onLine === false) return;
    if (busy) refreshDue = true;
    else run("read", { id });
  },{key:id,urgent:!periodic});
}
function canSend() {
  return !busy || (runningOp === "read" && pendingRead?.id === game?.id && !queued);
}
const positionWrites=new Set(["move","resign","offer","accept","decline"]);
async function run(op, args = {}, reconnect = false, afterCancel = null) {
  if(live()&&positionWrites.has(op)&&inputBlocked()){
    status("Reconnect to confirm the position first.");
    if(!busy&&visible&&navigator.onLine!==false)schedule(0);
    return;
  }
  // A lost queue acknowledgement may hide an already-created server match.
  // Reconcile it through the authenticated lobby before sending another join.
  if((trackingSearch()||uncertainSearch)&&["queue","friend","join"].includes(op))return;
  if (op === "cancel" || op === "lobby") disposePractice99();
  if (busy) {
    if ((op === "move" || (reconnect && op === "read" && args.id === game?.id)) && canSend()) {
      // Replace a stale read on the old connection. Its ticket can no longer
      // apply a late snapshot. Never abort or repeat an in-flight move.
      pendingRead.controller.abort();
      if (reconnect) refreshDue = false;
    } else if (reconnect && op === "read") {
      refreshDue = true;
      return;
    } else {
      if (runningOp === "read" && op !== "read" && !queued) queued = { op, args, epoch, afterCancel };
      return;
    }
  }
  const ticket = ++flight;
  const generation=recoveryGeneration;
  lobbyRetry = false;
  pendingRead = op === "read" ? { id: args.id, controller: new AbortController() } : null;
  if (pendingRead && hintedVersion > (game?.version ?? 0)) {
    lastHintRead = performance.now();
    hintedVersion = 0;
  }
  runningOp = op;
  busy = true;
  syncMatchBar();
  poll.cancel();
  const seq = epoch,
    start = performance.now(),
    requestedPly=game&&game.id===args.id?game.moves.length:null;
  let retry = false, prepared;
  if (op === "lobby") clocks.disconnect();
  if (op !== "read" && op !== "move") status("Connecting…");
  try {
    if(op==="read" && game?.waiting && args.id===game.id && game.kind==="queue" && game.seconds<86400){
      const pairedId=await window.pair85?.(game);
      if(seq!==epoch||ticket!==flight||(!visible&&!trackingSearch()))return;
      if(pairedId){disposePractice99();args={id:pairedId};pendingRead.id=pairedId;}
    }
    const network = op==="lobby" && resumeId && !game && !searchPreset && !uncertainSearch
      ? Promise.resolve({active:resumeId})
      : request(op,args,pendingRead?.controller);
    const listen = !inputBlocked() && seat && seat.id === args.id && (op === "move" || op === "read");
    let pushed = false;
    const data = await (listen ? Promise.race([network,new Promise(resolve => {
      signalWait = {id:args.id,op,move:args.move,resolve(update) {
        pushed = true;
        resolve(update);
      }};
    })]) : network);
    if (ticket !== flight || seq !== epoch) return;
    // Even a successful write from before the interruption may be out of date.
    if(live() && args.id===game.id && (op==="read" || positionWrites.has(op)) &&
       (generation!==recoveryGeneration || (inputBlocked() && (op!=="read" || pushed || navigator.onLine===false)))){
      refreshDue=navigator.onLine!==false;
      return;
    }
    if(op==="read" && live() && args.id===game.id &&
       (data.id!==args.id || data.side!==game.side || !Number.isSafeInteger(data.version) ||
        data.version<game.version || !Array.isArray(data.moves) ||
        !Number.isFinite(data.white_ms) || !Number.isFinite(data.black_ms)))
      throw Error("Reconnecting…");
    if (data.id && data.id === game?.id && data.version < game.version) return;
    if(!visible){
      if(!trackingSearch() && op!=="queue")return;
      if(!data.id||data.kind!=="queue")return;
      if(data.waiting&&!data.result){
        // Avoid re-rendering a hidden waiting room or restarting its practice puzzle.
        const switched=game?.id!==data.id;
        game=data;
        uncertainSearch=false;
        searchBadge();
        if(switched){try{watch(game.id)}catch{online=false}}
        return;
      }
      if(data.result||data.seconds>=86400){
        disconnect();game=null;headerMH?.render(null);el("match").hidden=true;el("gameActions").replaceChildren();searchBadge();
        foundNotice(data.result?"Search ended":"Daily opponent found · Open Play");
        return;
      }
      // This is a server-confirmed live match. Return immediately even if a
      // practice dialog was open. The visit handler reuses this in-flight read.
      for(const modal of document.querySelectorAll("dialog[open]"))modal.close();
      page("online");
    }
    if (["profile", "leaders", "lobby"].includes(op)) {
      const alert = op === "lobby" ? gameAlert : null;
      const target = data.active || (alert && dailyTarget(data.daily, alert));
      if (target && op !== "leaders") {
        const current = await request("read", { id: target });
        if (seq !== epoch || ticket !== flight || !visible) return;
        if (alert && !data.active && alert !== gameAlert) {
          if (gameAlert) queued = {op:"lobby", args:{}, epoch};
          return;
        }
        if (alert && (current.id !== target || alert.owner !== window.academyLocalProfile || !signedIn())) {
          clearGameAlert();
          return;
        }
        clearGameAlert();
        showGame(current, 0);
        if (!current.waiting) loadMatchFlags(current);
      } else {
        if (alert) clearGameAlert();
        showLobby({ ...data, period: args.period });
        if (alert) {
          status(alert.ref ? "This game is no longer active." : "No Daily games are waiting for your move.");
          window.dispatchEvent(new Event("dailyPosition235"));
        }
      }
    } else {
      const first = data.id !== game?.id;
      const joined = game?.waiting && !data.waiting;
      // A notification can arrive during an older background request. Its age
      // is unrelated to that request, especially during a blitz time scramble.
      prepared = showGame(data, pushed ? 0 : Math.min(1500, (performance.now() - start) / 2),
        {kind:op,started:start,move:args.move,ply:requestedPly,pushed});
      if (afterCancel && op === "cancel" && data.id === args.id && data.result === "cancelled" &&
          game?.id === args.id && !window.inMatch) {
        queueMicrotask(() => {
          if (visible && epoch === seq && game?.id === args.id && game.result === "cancelled") afterCancel();
        });
      }
      if ((first || joined) && !data.waiting) loadMatchFlags(data);
    }
  } catch (err) {
    if (ticket !== flight || seq !== epoch) return;
    if(!visible){
      if(op==="queue"&&!trackingSearch()){
        uncertainSearch=true;
        searchBadge();
      }else if(trackingSearch()){
        retry=true;
        queueButton.textContent="Checking search · Return to Play";
      }
      return;
    }
    disposePractice99();
    searchPreset = null;
    if (op === "lobby") clearGameAlert();
    const lostSearch = op==="queue" && (err.unconfirmed || err.name==="AbortError" ||
      err.name==="TypeError" || err.name==="SyntaxError" || err.message==="Failed to fetch" ||
      /resume your existing game|already in this queue/i.test(err.message));
    if(lostSearch){
      uncertainSearch=true;
      searchBadge();
      clocks.disconnect();
      retry=true;
      status("Search not confirmed. Checking the server for your match…");
      return;
    }
    if(live()&&(positionWrites.has(op)||op==="read"))restrictUntilSnapshot();
    cancelPickup();
    pre.clear();
    retry = true;
    if (!el("lobby").hidden && (err.message === "Failed to fetch" || err.name === "AbortError")) clocks.disconnect();
    status(
      op==="move"&&live() ? "Move not confirmed. Checking the server position…" :
      positionWrites.has(op)&&live() ? "Action not confirmed. Checking the server position…" :
      err.message === "Failed to fetch" || err.name === "AbortError"
        ? "Connection interrupted. Reconnect to check the position."
        : err.message,
    );
    preview = null;
    if (board) {
      paint();
      tick();
    }
  } finally {
    // An aborted fetch can still resolve. Never clear a newer request or roll it back.
    if (ticket !== flight) return;
    if (afterCancel && botOffer?.button) botOffer.button.disabled = false;
    const follow = signalWait?.follow;
    pendingRead = null;
    signalWait = null;
    busy = false;
    const pending = queued;
    queued = null;
    syncMatchBar();
    if (pending && (pending.op!=="cancel" || (pending.args.id===game?.id && game.waiting && !game.result)) &&
        (visible || (trackingSearch() && pending.op==="cancel")) && pending.epoch === epoch) {
      pre.clear();
      run(pending.op, pending.args, false, pending.afterCancel);
      return;
    }
    if (seq !== epoch && visible) {
      run("lobby");
      return;
    }
    if(!retry && visible && live() && !inputBlocked() && !preview && board.turn()===game.side){
      const reply=prepared || takeReply();
      if(reply){sendMove(reply);return;}
    }
    if (!retry && visible && live() && !refreshDue && follow && follow.ws === socket &&
        follow.v === hintedVersion && follow.v === game.version + 1) {
      hintedVersion = 0;
      schedule();
      // Re-enter the ordinary verification path against the now-confirmed version.
      receiveChange(socket,follow);
      return;
    }
    // The mover often receives their own notification before the POST completes.
    // Read again only if the response has not already confirmed that version.
    if (hintedVersion <= (game?.version ?? 0)) hintedVersion = 0;
    if (retry && visible && !game && (op==="lobby"||uncertainSearch)){
      lobbyRetry = true;
      poll.cancel();
      // Recover a lost search promptly, but back off if the lobby is also unavailable.
      poll.schedule(op==="queue"?700:5000,()=>{if(seq===epoch&&visible&&!game&&!busy&&!document.hidden&&navigator.onLine)run("lobby");},{key:"lobby"});
    }
    else if (retry) {
      if (navigator.onLine!==false && positionWrites.has(op)) schedule(200);
      else if (navigator.onLine !== false) schedule(3500);
    }
    else if (refreshDue) schedule(0);
    else if (hintedVersion) readHint();
    else schedule();
    refreshDue = false;
  }
}
let gameFlags = {}, flagsFor = null, cards301 = new Map(), avatar301;
function loadMatchFlags(data) {
  flagsFor = data.id;
  gameFlags = {};
  const cards = cards301 = new Map();
  paintNames(data);
  window.academyFlags?.([data.white,data.black]).then(flags=>{
    if(cards !== cards301 || game?.id !== data.id) return;
    gameFlags = flags || {};
    paintNames(game);
  }).catch(()=>{});
  for(const handle of [data.white,data.black]) refreshCard301(handle);
}

async function refreshCard301(handle) {
  if(!handle || /^guest/i.test(handle) || !signedIn()) return;
  const cards = cards301, match = flagsFor, owner = window.academyLocalProfile;
  const previous = cards.get(handle);
  try {
    const [{rpc},{avatar113}] = await Promise.all([
      import("./gallery.js?v=123"), import("./player113.js?v=125")
    ]);
    avatar301 = avatar113;
    const person = await rpc("academy_chat113",{op:"person",payload:{handle}});
    if(person?.handle?.toLowerCase() !== handle.toLowerCase()) throw Error();
    if(cards.get(handle) !== previous) return;
    cards.set(handle, person);
  } catch {
    if(!previous || cards.get(handle) !== previous) return;
    cards.set(handle,{...previous,status:null});
  }
  if(cards === cards301 && match === game?.id && owner === window.academyLocalProfile && !game.waiting)
    paintNames(game);
}

function connection301(node, label, state) {
  const dot = node.querySelector(".signal301");
  if(!dot || dot.dataset.state === state) return;
  dot.dataset.state = state;
  dot.title = label;
  dot.setAttribute("aria-label",label);
}

function paintNames(current) {
  const white=current.side==="w", mine=white?current.white:current.black, other=white?current.black:current.white;
  const flags=flagsFor===current.id ? gameFlags : {};
  function span(cls,text=""){
    const node=document.createElement("span");
    node.className=cls;
    node.textContent=text;
    return node;
  }
  function seat(node,handle,color,self){
    const card=flagsFor===current.id ? cards301.get(handle) : null;
    const face=span("portrait301");
    const dot=span("signal301");
    dot.setAttribute("role","img");
    face.append(avatar301 ? avatar301(handle,card?.avatar) : span("face113",handle?.[0] || "?"),dot);
    const details=span("details301"), line=span("handle301"), info=span("info301");
    // Academy achievements and user-selected titles are not federation credentials.
    if(["GM","IM","FM"].includes(card?.verified_fide_title))
      line.append(span("badge301",card.verified_fide_title));
    line.append(span("name301",handle || (self?"You":"Opponent")));
    const rating=card?.rating ?? (self ? lobbyRating : null);
    info.append(span("side301",sideName(color)),span("elo301",Number.isFinite(rating)?String(rating):"—"),
      window.academyFlag(flags[handle] || card?.region));
    details.append(line,info);
    node.replaceChildren(face,details);
    node.dataset.side=color;
    if(self){
      const state=el("matchConnection146").dataset.state || "idle";
      connection301(node,el("connectionMode146").textContent || "Connection unknown",state);
    } else {
      const status=card?.status;
      const label=({online:"Online",away:"Away",playing:"In game",offline:"Offline"})[status];
      connection301(node,label?"Last reported presence: "+label:"Presence unavailable",label?status:"unknown");
    }
  }
  seat(el("opName"),other,white?"b":"w",false);
  el("opName").disabled=!other||/^guest/i.test(other);
  el("opName").dataset.opponent88=el("opName").disabled?"":other;
  el("opName").title=el("opName").disabled?"":"View "+other+"’s record";
  seat(el("myName"),mine,current.side,true);
}
// Home has just received the lobby response. The automatic live-game
// restore runs synchronously during this event. Never reuse it on a later
// visit or use it as the match position: still read the authenticated game.
let resumeId=null;
window.addEventListener("home84",({detail})=>{
  if(detail!==window.academyHome84 || !code.test(detail?.active))return;
  resumeId=detail.active;
  queueMicrotask(()=>{resumeId=null});
});
let searchPreset = null;
// A notification only requests a read. Resolve it from the authenticated
// lobby so a current live match always takes priority over correspondence.
let gameAlert = null;
function clearGameAlert() {
  if (!gameAlert) return;
  gameAlert = null;
  if (el("match").hidden) el("lobby").hidden = false;
}
function dailyTarget(rows, alert) {
  if (!signedIn() || alert.owner !== window.academyLocalProfile || !Array.isArray(rows)) return;
  const games = rows.filter(g => code.test(g.id) && g.seconds >= 86400 &&
    !g.waiting && !g.invited && !g.result);
  // The server lists Daily games by earliest deadline. Never substitute
  // another game when the tapped push identified a particular board.
  return games.find(g => alert.ref ? g.id === alert.ref : g.mine)?.id;
}
function openNotification(ref = null) {
  if (window.inMatch || !signedIn() || (ref !== null && !code.test(ref))) return;
  if (busy && !["read","lobby"].includes(runningOp)) return;
  searchPreset = null;
  gameAlert = {ref, owner:window.academyLocalProfile};
  el("lobby").hidden = true;
  status("Opening game…");
  if (visible) run("lobby");
  else page("online");
}
export function prepareSearch({seconds,inc,rated}) {
  if (window.inMatch || (visible && game && !game.result)) return;
  searchPreset = {seconds,inc,rated};
  page("online");
}
// Quick starts require an explicit Home action. Refresh the lobby first so a
// pending match or an invitation takes priority. Never auto-queue on a URL.
export function quickStart(seconds, friend = false, inc = 0, rated = false) {
  if (window.inMatch || visible) return;
  // Match the lobby's half-minute live clock steps and exact Daily presets.
  const live = Number.isInteger(seconds) && seconds >= 30 && seconds <= 10800 &&
    seconds % 30 === 0 && Number.isInteger(inc) && inc >= 0 && inc <= 60;
  if (!live && !clockGroups.Daily.some(([s,i])=>s===seconds && i===inc)) return;
  if (!signedIn()) return page("account");
  const ranked = !friend && rated === true;
  searchPreset = { seconds, inc, rated: ranked, start: friend ? "invite" : ranked ? "rated" : "casual",
    requested: Date.now(), member: signedIn() };
  page("online");
}
function showLobby(data) {
  clearBotOffer();
  if (Number.isFinite(data.rating)) lobbyRating = data.rating;
  audioMode(null);recoveryAt=null;
  uncertainSearch=false;
  queueButton.hidden=pairedNote.hidden=true;
  disposePractice99();
  cancelPickup();
  releaseSeat();
  chat(null);
  pre.waiting(false);
  selected = "";
  disconnect();
  preview = null;
  game = board = null;
  connection.reset();updateConnection();
  window.inMatch = false;
  el("match").hidden = true;
  el("lobby").hidden = false;
  const { name } = data;
  showPlayer(data,signedIn());
  el("loginOnline").hidden = signedIn();
  clocks.lobby(data,signedIn());
  window.refreshDesk85?.();
  el("period").value = data.period || "all";
  displayCounts();
  showLeaders(data, seePlayer);
  showHistory(data.history, id => run("read",{id}),data.name);
  status(
    el("roomCode").value
      ? "Invitation ready. Select Join game to accept."
      : "Ready to play.",
  );
  if (searchPreset) {
    const {seconds, inc, rated, start, requested, member} = searchPreset;
    searchPreset = null;
    clocks.choose(seconds,inc);
    const action = el(start || (rated ? "rated" : "casual"));
    if (action.disabled) {
      status(signedIn() ? "Reconnect to refresh your account." : "Sign in to continue.");
      if (!signedIn()) el("loginOnline").focus();
      return;
    }
    if (start && runningOp === "lobby" && member === signedIn() && !document.hidden &&
        !queued && Date.now() - requested < 10000 && !el("roomCode").value) {
      queued = {op: start === "invite" ? "friend" : "queue", args:{seconds,inc,rated:start==="rated" && rated===true}, epoch};
      return;
    }
    status("Clock set. Select " + action.textContent + " to continue.");
    action.focus();
    action.scrollIntoView({block:"center"});
  }
}
// Keep the real history for repetition checks, PGN and review. Extend it only from
// authorized snapshots. Reloads and corrections rebuild from the server's full list.
function recordMove(uci){
  // The transport already uses UCI. Avoid parsing SAN for every candidate.
  lastPlayed=board.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]});
  const i=notation.length;
  confirmedMoves.push(lastPlayed);
  lastBrilliant=window.academyBrilliance(confirmedMoves);
  notation.push((i%2?"":1+i/2+". ")+lastPlayed.san+(lastBrilliant?"!!":""));
}
function syncBoard(next) {
  const append = board && game?.id === next.id &&
    game.moves.length <= next.moves.length && game.moves.every((m, i) => m === next.moves[i]);
  if (!append) {
    board = new Chess();
    lastPlayed = null;
    notation = [];
    confirmedMoves = [];
    lastBrilliant = "";
  }
  try {
    for (let i = notation.length; i < next.moves.length; i++) {
      recordMove(next.moves[i]);
    }
  } catch (err) {
    // Never use a partially applied suffix for play.
    board = new Chess();
    notation = [];
    confirmedMoves = [];
    lastBrilliant = "";
    lastPlayed = null;
    for (const uci of game?.moves || []) {
      recordMove(uci);
    }
    throw err;
  }
}
function showGame(next, latency, measurement={}) {
  if (!publicSearch99(next) || botOffer?.id !== next.id) clearBotOffer();
  if (!publicSearch99(next) || practice99?.id !== next.id) disposePractice99();
  const received=performance.now();
  bindSeat(next);
  searchPreset = null;
  const hadPreview = !!preview;
  const switched = next.id !== game?.id,
    recovered = !switched && connection.blocked(next.id) && measurement.kind==="read" && !measurement.pushed,
    changed = switched || recovered || game.version !== next.version;
  if (changed) {
    syncBoard(next);
    if(switched || next.result || next.waiting) restoreHistory();
    browsing=null;
    analysis=next.result && next.moves.length ? analysisTree(confirmedMoves) : null;
    if(analysis)renderedNotation=null;
    if (switched) liveRoot.querySelector(".mateCrown")?.remove();
    lastHintRead = -Infinity;
  }
  // Only skip the second paint for the exact position already on screen.
  // syncBoard still applies the authoritative move, including its history.
  const confirmedPreview = hadPreview && !switched && !next.result && !next.waiting &&
    next.side === game.side && next.moves.length === game.moves.length + 1 &&
    next.moves.at(-1) === previewMove && board.fen() === preview.fen();
  preview = null;
  if (switched || next.result || next.waiting) {
    cancelPickup();
    pre.waiting(false);
  }
  const endedNow = !switched && !game.result && !!next.result;
  const opponentMoved = !switched && next.moves.length > game.moves.length;
  // A move by this side on another device invalidates local input.
  if(opponentMoved && !next.waiting && !next.result && !confirmedPreview &&
     (next.moves.length>game.moves.length+1 || board.turn()!==next.side) && !hadPreview){
    cancelPickup();pre.clear();selected="";
  }
  const paired = game?.waiting && !next.waiting && !next.result;
  game = next;
  headerMH?.render(next);
  audioMode(next);
  if(connection.accept(next,measurement)){
    if(!switched&&recoveryAt!==null)speed.note('recover',received-recoveryAt);
    recoveryAt=null;
    if(measurement.kind==='read'&&!measurement.pushed)speed.note('sync',received-measurement.started);
    if(measurement.kind==='move'&&next.moves[measurement.ply]===measurement.move)
      speed.note('ack',received-measurement.started);
  }
  updateConnection();
  uncertainSearch=false;
  searchBadge();
  displayedAt = received - adjustClock(latency,switched||paired,measurement.pushed);
  // An unchanged poll may update clocks or chat. Keep controls and any
  // ongoing pickup intact, but still run the reconnect path for a lost socket.
  if (!changed && !hadPreview && live() && socket?.readyState === 1 &&
      !el("match").hidden && el("lobby").hidden) {
    chat(game);
    status(online ? "Live · Server clock" : "Connected · Server clock");
    tick();
    return;
  }
  // Consume an armed reply only on the confirmed ply. The caller sends it
  // once the current write is released. Paint the resulting position once.
  const prepared = opponentMoved && live() && !queued && board.turn() === game.side &&
    pre.ready() && pre.take(board,game.side,game.moves.length,lastPlayed);
  replyAt=prepared?received:null;
  try{
    const key="gm-live84:"+window.academyLocalProfile;
    if(live() && game.seconds<86400) sessionStorage.setItem(key,game.id);
    else sessionStorage.removeItem(key);
  }catch{}
  chat(game,recovered);
  const waiting = game.waiting || game.result === "cancelled";
  el("boardPanel").hidden = el("focusOnline84").hidden = waiting;
  el("match").classList.toggle("waitingRoom", waiting);
  el("match").toggleAttribute("data-daily236", !waiting && game.seconds >= 86400);
  el("clockInfo").hidden = waiting;
  el("match").hidden = false;
  el("lobby").hidden = true;
  // Only a fresh pairing or a new board. Polls and restored positions stay still.
  if (live() && (paired || (switched && !game.moves.length)) &&
      !document.hidden && window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches) {
    el("boardPanel").animate?.([{opacity: .72}, {opacity: 1}], {duration: 165, easing: "ease-out"});
  }
  if (paired || switched) el("match").scrollIntoView({block:"start"});
  if (!window.inMatch && live() && game.seconds<86400) window.dispatchEvent(new Event("liveStart"));
  if ((paired || switched) && live() && game.seconds>=86400) window.dispatchEvent(new Event("dailyMatchStarted125"));
  if (live()) {
    el("roomCode").value = "";
    el("join79").open = false;
    el("invitationForm").classList.remove("incoming");
  }
  window.inMatch = !!live() && game.seconds<86400;
  if (game.seconds >= 86400 && (switched || paired || opponentMoved || endedNow))
    window.dispatchEvent(new Event("dailyPosition235"));
  if (switched) reconnectDelay = 1000;
  if (game.result) disconnect();
  else if (switched || ((!socket || socket.readyState === 3) && performance.now() >= nextSocketAt)) {
    try {
      watch(game.id);
    } catch {
      online = false;
    }
  }
  const myColor = game.side;
  // A result belongs to the confirmed game, including non-move endings.
  // Polls, reconnects and opening a finished game should never replay it.
  if (endedNow) window.academySound?.finish?.(game,game.side);
  if (changed || hadPreview) {
    selected = "";
    const lastMove = lastPlayed;
    if(!game.result && opponentMoved && lastMove && lastMove.color!==game.side) window.academySound?.move(lastMove);
    if (confirmedPreview) window.academyMark(liveRoot,lastPlayed,lastBrilliant);
    else if (!waiting && !prepared) paint();
    if(!prepared && opponentMoved && !switched && !waiting && lastMove?.color!==game.side && lastMove)window.motion85?.("liveBoard",lastMove);
    cancelAnimationFrame(materialFrame);
    if(!waiting){
      const renderMaterial=()=>{if(game?.id===next.id)window.material85?.("live",confirmedMoves,game.side,board)};
      if(prepared)materialFrame=requestAnimationFrame(renderMaterial);
      else renderMaterial();
    }
    renderScore();
  }
  if (game.waiting) {
    delete el("myName").dataset.side;
    delete el("opName").dataset.side;
    el("opName").textContent="Waiting for opponent";
    el("opName").disabled=true;
    el("opName").title=el("opName").dataset.opponent88="";
    el("myName").textContent="Colors assigned at start";
  } else if (switched || paired || !el("opName").textContent) paintNames(game);
  el("rules").textContent =
    (game.rated ? "Rated" : game.kind==="queue" && !game.waiting ? "Casual · Elo protected" : "Casual") +
    " · " +
    (game.pool?game.pool+" · ":"") + formatClock(game.seconds,game.inc);
  status(
    game.result
      ? "Game closed"
      : game.waiting
        ? "Connected · Waiting"
        : online
          ? "Live · Server clock"
          : "Connected · Server clock",
  );
  const actions = el("gameActions");
  if((paired || runningOp==="queue"&&live()) && game.seconds<86400){
    window.academySound?.play("start");
    window.paired85?.(game.id);
    if(el("found85").checked)foundNotice("Match found · "+formatClock(game.seconds,game.inc)+" · You play "+sideName(game.side));
  }
  const queue=game.kind==="queue" && !game.result;
  const searchNote=el("searchRange85");
  searchNote.hidden=!(queue && game.waiting);
  if(!searchNote.hidden) {
    const liveNote = game.rated
      ? "Looking within 150 Elo first. After 12 seconds, any rating can match. Gaps over 400 or a casual request mean no rating change."
      : "All ratings welcome. This game is unrated.";
    searchNote.textContent=game.seconds<86400 ? liveNote :
      game.rated ? "All ratings welcome. Gaps over 400 Elo play unrated." : "All ratings welcome. This game is unrated.";
  }
  // An unchanged fallback poll (or a move with no draw-offer change) must
  // not replace active controls and steal focus or invalidate a pointer press.
  const controlsKey=live()?game.id+":"+String(game.offer||"none"):"";
  const keepLiveControls=!!controlsKey && actions.dataset.liveKey148===controlsKey;
  actions.dataset.liveKey148=controlsKey;
  // Keep keyboard focus and pointer presses on Cancel across queue polls.
  const priorCancel = !switched && publicSearch99(game) && actions.querySelector("[data-cancel99]");
  if (!priorCancel && !keepLiveControls) actions.replaceChildren();
  if(game.seconds>=86400 && !game.result && !keepLiveControls)button(actions,"Back to Daily games",()=>run("lobby"));
  const act=op=>{if(game?.id===next.id && actions.dataset.liveKey148===controlsKey){if(live()&&inputBlocked()){status("Reconnect to confirm the position first.");return;}run(op,{id:game.id,version:game.version});}};
  if (!game.waiting || game.invited || game.result || game.kind !== "friend") {
    el("sharing").hidden = true;
    el("shareUrl").value = "";
  }
  if (game.result) {
    const d = game.delta * (game.side === "w" ? 1 : -1);
    el("gameStatus").textContent =
      game.reason +
      (game.result === "cancelled"
        ? ""
        : " · " +
          game.result +
          (game.rated ? " · " + (d >= 0 ? "+" : "") + d + " " + (game.pool||"Academy") + " Elo" : ""));
    button(actions, "Back to lobby", () => run("lobby"));
    if (game.result !== "cancelled") {
      if (game.rated) {
        const skill=document.createElement("small");
        skill.style.display="block";
        el("gameStatus").append(skill);
        void showSkill299(game.id,skill);
      }
      if (endedNow && game.moves.length) window.dispatchEvent(new Event("matchFinished125"));
      if (endedNow && game.moves.length && el("engineContribution")?.checked) {
        const batch = [board.history({verbose:true}), game.result];
        import("./src/engine/telemetry.js").then(m => m.gameCompleted(...batch)).catch(() => {});
      }
      window.academyResult({
        position: board, board: el("liveBoard"), side: myColor,
        opponent: el("opName").dataset.opponent88,
        players:{w:game.white,b:game.black}, delta:game.rated?game.delta:null,
        result: game.result, reason: game.reason, announce: endedNow,
        replay: () => act("rematch"), rematch: true,
        review: game.moves.length ? ply=>review(ply) : null,
        alternate: ["New game", () => run("lobby")],
        extra: game.rated ? (d >= 0 ? "+" : "") + d + " " + (game.pool || "Academy") + " Elo" : "",
      });
      matchBar(actions, game, act);
      if (game.moves.length) button(actions, "Review game", review).dataset.review300="";
      if(game.moves.length)button(actions,"Moves",openHistory).type="button";
      button(actions, "Save PGN", download);
      const openReplay = async ply => {
        const id = game.id, source = pgn(), flipped = game.side === "b";
        try {
          const {replay} = await import("./match-replay.mjs");
          if (game?.id === id && game.result) replay(source, ply, flipped);
        } catch (error) {
          status("Could not open replay. " + error.message);
        }
      };
      button(actions, "Replay / PGN", () => openReplay(0));
      if(game.moves.length)window.dispatchEvent(new CustomEvent("completed68",{detail:{game,actions}}));
      const headline = game.result==="1/2-1/2"?"Draw":game.result===(myColor==="w"?"1-0":"0-1")?"Victory":"Defeat";
      button(actions,"Share result",()=>shareCard(headline,game.reason+" · "+formatClock(game.seconds,game.inc),new URL('./?go=online',location.href).href,el("netState")));
    }
  } else if (game.waiting) {
    el("gameStatus").textContent =
      game.kind === "queue" && game.seconds>=86400 ? "Daily search active for up to seven days. You can leave this page." : game.kind === "queue"
        ? game.rated
          ? "Looking for a rated opponent… Up to 2 minutes."
          : "Looking for a casual opponent… Up to 2 minutes."
        : game.kind === "friend"
          ? game.invited ? game.white+" challenged you" : "Send your friend this link"
          : game.invited
            ? "Rematch requested"
            : "Waiting for rematch";
    if (game.kind === "friend" && !game.invited) {
      el("sharing").hidden = false;
      el("shareInvite").hidden = typeof navigator.share !== "function";
      el("invitePrivacy").textContent = game.seconds >= 86400
        ? "Share privately. A verified account is required. Expires in 7 days."
        : "Share privately. The first player to join starts the clock. Expires in 30 minutes.";
      el("shareUrl").value =
        location.origin + location.pathname + "?play=friend#play=" + game.id;
    }
    if (game.invited) button(actions, game.kind==="friend"?"Accept challenge":"Accept rematch", () => act("join"));
    window.dispatchEvent(new CustomEvent("waiting66",{detail:game}));
    const cancel = priorCancel || button(actions, "Cancel", () => act("cancel"));
    if (publicSearch99(game)) {
      cancel.dataset.cancel99 = "1";
      offerCrownforge(actions);
      offerPractice99(actions);
    }
  } else {
    el("gameStatus").textContent =
      (board.turn() === myColor ? "Your move" : "Opponent’s move") +
      (board.isCheck() ? " · Check" : "");
    if (!keepLiveControls) {
      matchBar(actions, game, act);
      const historyAction=button(actions,"Moves",openHistory);
      historyAction.type="button";
      historyAction.dataset.history="";
    }
  }
  tick();
  return prepared;
}
function pgn() {
  board.header(
    "White",
    game.white,
    "Black",
    game.black,
    "Result",
    game.result,
    "TimeControl",
    game.seconds>=86400?"1/"+game.seconds:game.seconds + "+" + game.inc,
    "Event",
    game.rated ? "Academy rated" : "Academy casual",
  );
  return board.pgn();
}
function review(ply) {
  window.academyReview(pgn(), game.side, game.rated===false?game.id:undefined,game.id,Number.isInteger(ply)?ply:undefined);
}
function download() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([pgn()], { type: "application/x-chess-pgn" }),
  );
  a.download = game.id + ".pgn";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
// Supplemental rating only. Old games have no Glicko period.
async function showSkill299(id, target) {
  try {
    const token = await access();
    if (!token || game?.id !== id || !game.result) return;
    const res = await fetch(project + "/rest/v1/rpc/academy_skill299", {
      method:"POST", redirect:"error", cache:"no-store", signal:AbortSignal.timeout(5000),
      headers:{apikey:publishable,Authorization:"Bearer "+token,"Content-Type":"application/json"},
      body:JSON.stringify({match_id:id})
    });
    if (!res.ok) return;
    const data=await res.json();
    if (!data || game?.id!==id || !game.result || !target.isConnected ||
        ![data.rating,data.change,data.rd].every(Number.isFinite)) return;
    target.textContent="Glicko-2 · "+data.rating+" ("+(data.change>0?"+":"")+data.change+") · RD "+data.rd;
    target.title="Rating deviation measures uncertainty. A smaller number means a more established rating.";
  } catch { /* Results and Elo remain available when the optional report is offline. */ }
}
function matchTime(ms, daily, running = true) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  if (daily && seconds >= 3600)
    return Math.floor(seconds / 86400)+"d "+Math.floor(seconds % 86400 / 3600)+"h "+Math.floor(seconds % 3600 / 60)+"m";
  // Show completed tenths on the running side. A nonzero clock must never read 0:00.
  if (running && ms > 0 && ms < 10000) {
    const tenths = Math.max(1, Math.floor(ms / 100));
    return "0:" + String(Math.floor(tenths / 10)).padStart(2, "0") + "." + tenths % 10;
  }
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
function tick() {
  if (!visible || !game || document.hidden) return;
  updateConnection();
  if (preview && !inputBlocked() && performance.now() - previewAt >= 500 && el("netState").textContent !== "Confirming move…")
    status("Confirming move…");
  const instant299=performance.now();
  for (const color of ["w", "b"]) {
    const clock = el(color === game.side ? "myTime" : "opTime"),
      running = live() && !preview && board.turn() === color;
    const ms =
      (color === "w" ? game.white_ms : game.black_ms) -
      (running ? instant299 - displayedAt
        : preview && color === game.side ? previewAt - displayedAt : 0);
    const clockText = matchTime(ms, game.seconds >= 86400, running);
    clock.classList.toggle("dailyTime", clockText.includes("d"));
    clock.classList.toggle("criticalTime", !!running && ms > 0 && ms < 5000);
    if (clock.role !== "timer") clock.role = "timer";
    if (clock.textContent !== clockText) clock.textContent = clockText;
    clock.classList.toggle("running", !!running);
    clock.classList.toggle("low", !!running && ms <= 10000);
    const warning=!!running && ms>0 && ms<30000;
    if(warning && color===game.side && clock.dataset.warned!==game.id){
      clock.dataset.warned=game.id;
      window.buzz85?.();
    }
    clock.classList.toggle("warning85",warning);
    if (
      running &&
      navigator.onLine!==false &&
      ms <= 0 &&
      !busy &&
      performance.now() - displayedAt > 1600 &&
      performance.now() - lastFlag > 3000
    ) {
      lastFlag = performance.now();
      run("read", { id: game.id });
    }
  }
}
let lastFlag = 0;
// Only increase the refresh rate during the final ten seconds.
function scheduleClock299(){
  tick();
  const playing=visible && !document.hidden && live() && !preview;
  const left=playing ? (board.turn()==="w"?game.white_ms:game.black_ms)-(performance.now()-displayedAt) : Infinity;
  // Align updates to the next displayed boundary even after a delayed callback.
  const nextBoundary = left <= 10000 ? Math.floor(left % 100) + 1 : Math.ceil(left % 1000 || 1000);
  const delay = playing && left > 0
    ? Math.min(200, nextBoundary, Math.ceil(left))
    : playing || preview ? 200 : 750;
  if (delay !== cadence299) {
    clearInterval(timer299);
    cadence299 = delay;
    timer299 = setInterval(scheduleClock299, delay);
  }
}
let cadence299 = 200, timer299 = setInterval(scheduleClock299, cadence299);
function playComputer(){
  if (window.inMatch || game?.waiting || busy) return;
  if (el("ahistory").textContent.trim() && !confirm("Replace your current practice board with a new unrated Crownforge game?")) return;
  el("apos").value="start";
  el("aside").value="w";
  el("amode").value="engine";
  page("arena");
  el("areset").click();
  el("arena").scrollIntoView({block:"start"});
}
el("instantAI").onclick=el("galleryAI").onclick=playComputer;
// Browsing uses a detached position. Clocks and game actions still use board.
let browsing = null;
const score = el("liveMoves");
score.setAttribute("role","group");
score.setAttribute("aria-label","Game moves");
const historyPanel=score.parentElement;
const homeSlot=document.createComment("move history");
historyPanel.before(homeSlot);
const sheet=document.createElement("dialog");
sheet.className="moveSheet";
sheet.setAttribute("aria-label","Move history");
el("match").append(sheet);
const dismissHistory=button(sheet,"Close",()=>sheet.close());
dismissHistory.type="button";
function restoreHistory(){
  if(sheet.open)sheet.close();
  if(historyPanel.parentElement===sheet)homeSlot.after(historyPanel);
}
sheet.addEventListener("close",()=>{if(!sheet.open)restoreHistory()});
function openHistory(){
  if(browsing && !analysis){jumpToMove(notation.length-1);return}
  sheet.prepend(historyPanel);
  sheet.showModal();
  markScore(plyNow()-1);
}
const returnButton = button(score.previousElementSibling,"Back to live",()=>analysis?resetLine.click():jumpToMove(notation.length-1));
returnButton.type="button";
returnButton.hidden=true;
const heading = document.createElement("span");
heading.className="scoreHeading";
heading.innerHTML="<span>#</span><span>White</span><span>Black</span>";

let analysis=null;
const tools=document.createElement("div");
tools.className="scoreTools";
tools.hidden=true;
score.after(tools);
function nav(label,fn){
  const b=button(tools,label,fn);
  b.type="button";
  return b;
}
function stepTo(ply){
  if(analysis){
    const path=analysis.line();
    showNode(path[Math.max(0,Math.min(path.length-1,ply))]);
  }else if(notation.length){
    jumpToMove(Math.max(-1,Math.min(notation.length-1,ply-1)));
  }
}
function plyNow(){return analysis ? analysis.current.ply : browsing ? browsing.index+1 : notation.length}
const first=nav("Start",()=>stepTo(0));
const back=nav("Previous",()=>stepTo(plyNow()-1));
const forward=nav("Next",()=>stepTo(plyNow()+1));
const last=nav("End",()=>stepTo(Infinity));
const choicesBox=document.createElement("select");
choicesBox.setAttribute("aria-label","Play a variation");
tools.append(choicesBox);
choicesBox.onchange=()=>{
  if(!analysis || !game?.result || !choicesBox.value)return;
  analysis.play(choicesBox.value);
  showNode(analysis.current);
};
const resetLine=nav("Main line",()=>{
  if(!analysis)return;
  analysis.reset();
  showNode(analysis.current);
});
historyPanel.addEventListener("keydown",e=>{
  if(e.target===choicesBox || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey)return;
  const target={ArrowLeft:plyNow()-1,ArrowRight:plyNow()+1,Home:0,End:Infinity}[e.key];
  if(typeof target!=="number")return;
  e.preventDefault();
  stepTo(target);
});
function refreshTools(){
  const ply=plyNow();
  const path=analysis?.line();
  tools.hidden=!notation.length;
  first.disabled=back.disabled=ply===0;
  last.disabled=forward.disabled=ply===(path?path.length-1:notation.length);
  choicesBox.hidden=resetLine.hidden=!analysis;
  if(!analysis)return;
  const legal=analysis.position().moves();
  choicesBox.replaceChildren(new Option(legal.length?"Try another move…":"Game over",""));
  choicesBox.disabled=!legal.length;
  for(const san of legal){
    const known=analysis.current.children.find(n=>n.move.san===san);
    const suffix=!known?"":analysis.main[known.ply]===known?" · played":" · saved line";
    choicesBox.add(new Option(san+suffix,san));
  }
}
function showNode(node){
  if(!analysis || !game?.result)return;
  analysis.select(node);
  const path=analysis.line();
  browsing=node===analysis.main.at(-1)?null:
    {index:node.ply-1,position:analysis.position(),move:node.move};
  paint();
  window.material85?.("live",path.slice(1,node.ply+1).map(n=>n.move),game.side,browsing?.position||board);
  score.replaceChildren(heading);
  for(const n of path.slice(1)){
    const i=n.ply-1;
    const played=n===analysis.main[n.ply];
    const cell=scoreCell(i,played?notation[i].replace(/^\d+\. /,""):n.move.san,()=>showNode(n));
    if(!played)cell.dataset.alternate="";
  }
  for(const parent of path){
    if(parent.children.length<2)continue;
    const group=document.createElement("div");
    group.className="scoreBranches";
    for(const child of parent.children){
      if(child===path[child.ply])continue;
      const prefix=Math.ceil(child.ply/2)+(child.ply%2?". ":"... ");
      const b=button(group,prefix+child.move.san+(analysis.main[child.ply]===child?" · Main":" · Variation"),()=>showNode(child));
      b.type="button";
    }
    score.querySelector('[data-ply="'+Math.min(path.length-2,childRowEnd(parent))+'"]').after(group);
  }
  markScore(node.ply-1);
  if(sheet.open)restoreHistory();
  else (score.querySelector('[aria-current]')||forward).focus({preventScroll:true});
}
function childRowEnd(parent){return parent.ply+(parent.ply%2?0:1)}

function jumpToMove(index){
  if(analysis){stepTo(index+1);return}
  if (!game || preview || (index!==-1 && !confirmedMoves[index])) return;
  cancelPickup();
  selected="";
  pre.waiting(false);
  pre.clear();
  browsing = index===notation.length-1 ? null :
    {index, position:index<0?new Chess():new Chess(confirmedMoves[index].after),move:confirmedMoves[index]};
  paint();
  window.material85?.("live",browsing ? confirmedMoves.slice(0,index+1) : confirmedMoves,
    game.side,browsing?.position || board);
  markScore(index);
  if(sheet.open){restoreHistory();return}
  (score.querySelector('[aria-current="step"]')||forward).focus({preventScroll:true});
}
function markScore(index){
  refreshTools();
  if(index<0)score.scrollTop=0;
  const toggle=el("gameActions").querySelector("[data-history]");
  if(toggle){
    toggle.textContent=browsing?"Back to live":"Moves";
    toggle.setAttribute("aria-pressed",String(!!browsing));
  }
  returnButton.hidden=!browsing;
  returnButton.textContent=game.result ? "Latest position" : "Back to live";
  score.querySelector("[aria-current]")?.removeAttribute("aria-current");
  const active=score.querySelector('[data-ply="'+index+'"]');
  active?.setAttribute("aria-current","step");
  cancelAnimationFrame(scrollMovesFrame);
  if(active) scrollMovesFrame=requestAnimationFrame(()=>{
    const box=score.getBoundingClientRect(), cell=active.getBoundingClientRect();
    const top=box.top+heading.offsetHeight;
    if(cell.top<top) score.scrollTop+=cell.top-top;
    else if(cell.bottom>box.bottom) score.scrollTop+=cell.bottom-box.bottom;
  });
}
let renderedNotation;
function renderScore(){
  if(renderedNotation!==notation){
    renderedNotation=notation;
    score.replaceChildren(heading);
  }
  for(let i=score.childElementCount-1;i<notation.length;i++){
    scoreCell(i,notation[i].replace(/^\d+\. /,""),()=>jumpToMove(i));
  }
  markScore(notation.length-1);
}
function scoreCell(i,san,choose){
    const number=Math.floor(i/2)+1;
    const cell=button(score,san,choose);
    cell.type="button";
    cell.dataset.ply=i;
    cell.setAttribute("aria-label",number+". "+(i%2?"Black":"White")+" "+san);
    if(!(i%2)){
      const label=document.createElement("span");
      label.textContent=number+". ";
      label.setAttribute("aria-hidden","true");
      cell.prepend(label);
    }
    return cell;
}

let matingPreview=false;
function paint() {
  const position = browsing?.position || preview || board;
  if(!position)return;
  const root = el("liveBoard"),
    last = browsing ? browsing.move?.lan : preview ? previewMove : game.moves.at(-1);
  const flipped = game.side === "b";
  if (root.dataset.orientation !== String(flipped) || root.children.length !== 64) {
    root.replaceChildren();
    root.dataset.orientation = String(flipped);
  }
  el("upgrade").replaceChildren();
  const targets = selected ? choices : [];
  const from = last?.slice(0,2), to = last?.slice(2,4);
  if (browsing || !game.result) root.querySelector(".mateCrown")?.remove();
  for (let i = 0; i < 64; i++) {
    const j = game.side === "b" ? 63 - i : i,
      s = "abcdefgh"[j % 8] + (8 - (j >> 3)),
      p = position.get(s);
    const signature = p ? p.color + p.type : "-";
    let b = root.children[i];
    if (!b) {
      b = button(root, "", event => {
        // Pointer gestures complete on release. Keep keyboard and assistive
        // activation without firing the following browser click a second time.
        if (!window.PointerEvent || (!event.pointerType && !event.detail &&
            !event.sourceCapabilities?.firesTouchEvents)) tap(s);
      });
      b.dataset.square = s;
    }
    if (b.dataset.pieceSignature !== signature) {
      b.textContent = p ? glyph[p.color === "w" ? p.type.toUpperCase() : p.type] : "";
      b.dataset.pieceSignature = signature;
      b.toggleAttribute("data-own", !!p && p.color === game.side);
      b.setAttribute("aria-label", s + (p ? " " + sideName(p.color) + " " + piece[p.type] : ""));
      const label = document.createElement("span");
      label.className = "coord";
      label.textContent = s;
      b.append(label);
    }
    const squareClass = "sq " + (((j >> 3) + (j % 8)) % 2 ? "dark" : "light") + (p?.color === "w" ? " white" : " black") + ((s === from || s === to) ? " last" : "") + (selected === s ? " selected" : "") + (targets.some(m => m.to === s) ? " legal" : "");
    if (b.className !== squareClass) b.className = squareClass;
  }
  window.ground233?.(root,position,flipped,{from,to},{
    locked:!!browsing || !live(),passthrough:!browsing && live() && position.turn()!==game.side,
    selected:position.turn()===game.side ? pre.source() || selected : ""
  });
  window.academyMark(root,browsing ? browsing.move : lastPlayed,preview || browsing ? "" : lastBrilliant);
  // Results come from the server. Avoid generating all legal moves on each repaint.
  if(browsing || !live() || (preview&&matingPreview))pre.waiting(false);
  else if(position.turn()!==game.side)pre.waiting(allowPremovesMH);
}
function sendMove(m) {
  if(browsing)return;
  const at=performance.now();
  if (inputBlocked() || preview || !live() || board.turn() !== game.side || !canSend()) return;
  // Both input paths supply a legal verbose chess.js Move. Drop stale
  // promotion callbacks and reuse its FEN instead of parsing the move twice.
  if (m.before !== board.fen()) return;
  const played = m, candidate = new Chess(m.after);
  matingPreview=played.san.endsWith('#');
  preview = candidate;
  previewMove = played.lan;
  previewAt = performance.now();
  selected = "";
  if(replyAt!==null){speed.note('reply',at-replyAt);replyAt=null}
  run("move", { id: game.id, version: game.version, move: played.lan });
  window.motion85?.("liveBoard",played);
  paint();
  speed.note('local',performance.now()-at);
  speed.next('frame',at);speed.moving();
  tick();
  if(!played.san.endsWith("#"))
    window.academySound?.move(played);
}
function unselect() {
  selected = "";
  choices = [];
  for (const tile of liveRoot.querySelectorAll(".selected,.legal"))
    tile.classList.remove("selected","legal");
  el("upgrade").replaceChildren();
}
function cancelSelection() {
  if (selected) unselect();
  pre.clear();
}
function selectPiece(square) {
  if (selected === square) return;
  unselect();
  selected = square;
  choices = board.moves({square,verbose:true});
  const targets = new Set(choices.map(m=>m.to));
  for (const b of liveRoot.children) {
    if (b.dataset.square === square) b.classList.add("selected");
    else if (targets.has(b.dataset.square)) b.classList.add("legal");
  }
}
function takeReply() {
  const partial = pre.source();
  const reply = pre.take(board,game.side,game.moves.length,lastPlayed);
  if (!reply && partial && board.get(partial)?.color === game.side)
    selectPiece(partial);
  return reply;
}
function pressSquare(square) {
  if(browsing)return null;
  if (!live() || !visible || inputBlocked()) return null;
  const g = preview || board, own = g.get(square)?.color === game.side;
  const waiting = g.turn() !== game.side;
  if(waiting&&!allowPremovesMH)return null;
  if (!waiting && (preview || !canSend())) return null;
  const from = own ? square : waiting ? pre.source() : selected;
  if (!from) {
    // A second tap on a queued destination cancels the premove.
    if (waiting) tap(square);
    return null;
  }
  const context = {
    own, from, id:game.id, side:game.side, type:g.get(from)?.type,
    ply:game.moves.length + Number(!!preview), waiting,
  };
  if (own) tap(square);
  return context;
}
function releaseSquare(start, square) {
  if(browsing)return;
  if (!live() || !visible || inputBlocked() || start.id !== game.id || start.side !== game.side) return;
  const g = preview || board, p = g.get(start.from);
  const delta = game.moves.length + Number(!!preview) - start.ply;
  // Acknowledging our preview doesn't change the displayed position. An opponent
  // reply during pickup may advance one ply. Validate the release on that board.
  if (delta < 0 || delta > Number(start.waiting) || !p ||
      p.color !== game.side || p.type !== start.type) return cancelSelection();
  if (square === start.from) return;
  if (g.turn() !== game.side) {
    if(!allowPremovesMH)return;
    if (start.own && pre.source() !== start.from) {
      pre.clear();
      tap(start.from);
    }
    // A deliberate drag may anticipate a capture on an occupied friendly
    // square. Two separate taps still reselect a friendly piece.
    if (pre.source() === start.from)
      pre.tap(g,game.side,square,game.moves.length+(preview?2:1),start.own);
    return;
  }
  if (start.own && g.get(square)?.color === game.side) return cancelSelection();
  if (preview || !canSend()) return;
  selectPiece(start.from);
  if (start.own && !choices.some(m=>m.to === square)) return unselect();
  tap(square);
}
function tap(square) {
  if(browsing)return;
  if(inputBlocked())return;
  if(live() && (preview||board).turn()!==game.side){
    if(!allowPremovesMH)return;
    return pre.tap(preview||board,game.side,square,game.moves.length+(preview?2:1));
  }
  if (preview || !live() || board.turn() !== game.side || !canSend()) return;
  if (board.get(square)?.color === game.side) return selectPiece(square);
  if (!selected) return;
  const moves = choices.filter(m => m.to === square);
  if (moves.length === 1) sendMove(moves[0]);
  else if (moves.length > 1) {
    const upgrade=el("upgrade");
    upgrade.replaceChildren();
    const returnFocus=()=>liveRoot.querySelector('[data-square="'+square+'"]')?.focus?.({preventScroll:true});
    const dismiss=()=>{unselect();returnFocus();};
    for (const m of [...moves].sort((a,b)=>"qrbn".indexOf(a.promotion)-"qrbn".indexOf(b.promotion)))
      button(upgrade, "Promote to "+piece[m.promotion], () => {sendMove(m);returnFocus();});
    button(upgrade,"Cancel promotion",dismiss);
    upgrade.onkeydown=e=>{if(e.key==="Escape"){e.preventDefault();dismiss();}};
    upgrade.children[0]?.focus?.({preventScroll:true});
  } else { window.academySound?.play("illegal");status("Choose a marked legal square."); }
}
for (const [id, op] of [
  ["invite", "friend"],
  ["rated", "queue"],
  ["casual", "queue"],
]) {
  el(id).onclick = () => {
    const {seconds,inc}=clocks.selection();
    run(op, { seconds, inc, rated: id === "rated" });
  };
}

el("period").onchange = () => run("leaders", { period: el("period").value });
el("roomCode").onkeydown = e => { if (e.key === "Enter") el("join").click(); };
el("join").onclick = () => {
  const id = idFrom(el("roomCode").value);
  if (!code.test(id)) {
    status("Paste a valid invitation.");
    el("roomCode").focus();
    return;
  }
  run("join", { id });
};
el("shareInvite").onclick = async () => {
  if (!game?.waiting || game.result || game.kind !== "friend") return;
  const id = game.id;
  try {
    await navigator.share({
      title: "GM Academy",
      text: "Play chess with me · " + formatClock(game.seconds, game.inc),
      url: el("shareUrl").value,
    });
  } catch (error) {
    if (game?.id === id && game.waiting && error.name !== "AbortError")
      status("Sharing unavailable. Use Copy link instead.");
  }
};
el("copyInvite").onclick = async () => {
  try {
    await navigator.clipboard.writeText(el("shareUrl").value);
    status("Invitation copied.");
  } catch {
    el("shareUrl").select();
    status("Copy the selected invitation.");
  }
};
el("reconnect").onclick = () =>
  game && !game.result ? run("read", { id: game.id }, true) : run("lobby");
window.addEventListener("identityChanged", () => {
  clearGameAlert();
  clearBotOffer();
  lobbyRating = null;
  disposePractice99();
  searchPreset = null;
  epoch++;
  uncertainSearch=false;
  queueButton.hidden=pairedNote.hidden=true;
  releaseSeat();
  selected = "";
  disconnect();
  preview = null;
  game = board = null;
  connection.reset();updateConnection();
  window.inMatch = false;
  if (visible) run("lobby");
});
window.addEventListener("visit", ({ detail }) => {
  visible = detail === "online";
  if(visible)audioMode(game);
  searchBadge();
  if (!visible) disposePractice99();
  if (!visible) {
    searchPreset = null;
    clearGameAlert();
  }
  if (visible) {
    el("period").value = "all";
    if (!gameAlert && game && !game.result) run("read", { id: game.id });
    else run("lobby");
  } else if (!window.inMatch) {
    if(trackingSearch() || runningOp==="queue"&&busy)return;
    epoch++;
    releaseSeat();
    selected = "";
    disconnect();
    game = null;
    connection.reset();updateConnection();
  }
});
window.addEventListener("offline",()=>{
  syncMatchBar();
  if(live()){
    disconnect();
    restrictUntilSnapshot();
    status("Offline. Server clock continues; reconnect to sync the game.");
  }
});
window.addEventListener("online", () => {
  syncMatchBar();
  if(live())restrictUntilSnapshot();
  nextSocketAt = 0;
  searchBadge();
  if(live()&&visible)restoreTransport();
  if (visible||trackingSearch()) el("reconnect").click();
});
function restoreTransport(){
  if(!game||game.result||navigator.onLine===false)return;
  pipe.resume();
  nextSocketAt=0;
  try{watch(game.id)}catch{online=false}
}
let matchHiddenAt=0;
document.addEventListener("visibilitychange", () => {
  if(document.hidden){matchHiddenAt=performance.now();return}
  if((!visible&&!trackingSearch())||!navigator.onLine)return;
  if(live()&&matchHiddenAt&&performance.now()-matchHiddenAt>5000){
    restrictUntilSnapshot();
    if(!online||performance.now()-lastHeartbeat>15000)restoreTransport();
    matchHiddenAt=0;
    run("read",{id:game.id},true);
    return;
  }
  matchHiddenAt=0;
  if (game && !game.result) schedule(0);
  // The background tab can miss the one-shot lobby retry while hidden.
  else if (lobbyRetry && !game && !busy) run("lobby");
});
window.addEventListener("pageshow",e=>{
  if(e.persisted&&live()&&visible){restrictUntilSnapshot();restoreTransport();if(navigator.onLine!==false)run("read",{id:game.id},true)}
});
function invitation() {
  if (location.hash.startsWith("#play=") && code.test(idFrom(location.hash))) {
    el("join79").open = true;
    el("roomCode").value = idFrom(location.hash);
    el("invitationForm").classList.add("incoming");
    history.replaceState(null, "", location.pathname + location.search);
    page("online");
  } else if (location.search === "?play=guest" && !location.hash)
    page("online");
}
window.addEventListener("hashchange", invitation);
invitation();

function honor(place){
 return ["The Immortal","Grand Elite","Royal Master"][place-1] || (place<=10?"Ascendant":"");
}
const counters={online:"royalOnline",completed:"royalGames",active:"royalMatches"};
let checking=false,lastInput=Date.now(),lastPulse=0,wasAway=false,presenceEpoch=0;
function noteInput(){
 lastInput=Date.now();
 if(wasAway && lastInput-lastPulse>5000)royalCounts();
}
for(const name of ["pointerdown","pointermove","keydown","scroll","touchstart"])
 document.addEventListener(name,noteInput,{passive:true});
async function royalCounts(){
 const member=signedIn();
 el("liveCounts98").hidden=!member;
 if(!member){el("communityCounts").hidden=true;return;}
 if(checking||!navigator.onLine)return;
 const away=document.hidden||Date.now()-lastInput>=120000;
 if(document.hidden&&wasAway)return;
 lastPulse=Date.now();
 wasAway=away;
 checking=true;
 const generation=presenceEpoch;
 try{
 const d=await request("kingdom",{period:away?"away":"pulse"});
 if(generation!==presenceEpoch||!signedIn())return;
 if(!Object.keys(counters).every(k=>Number.isSafeInteger(d[k])&&d[k]>=0))throw Error();
 for(const [key,id] of Object.entries(counters))el(id).textContent=d[key].toLocaleString();
 el("royalCountStatus").textContent="Active in the last 90 seconds · Updated "+new Date().toLocaleTimeString();
 displayCounts();
 }catch{
 if(generation!==presenceEpoch||!signedIn())return;
 for(const id of Object.values(counters))el(id).textContent="—";
 el("royalCountStatus").textContent="Live counts unavailable. Retrying automatically.";
 displayCounts();
 }finally{if(generation===presenceEpoch)checking=false;}
}
// Keep the ordinary 45s pulse. Reuse it for explicit refreshes without
// letting repeated taps exhaust the presence request budget.
let lastManualCount = 0;
el("refreshActivity").addEventListener("click",()=>{
  if(checking || Date.now()-lastManualCount < 10000)return;
  lastManualCount=Date.now();
  royalCounts();
});
window.addEventListener("online",royalCounts);
royalCounts();setInterval(()=>{
  royalCounts();
  if(!document.hidden && navigator.onLine && window.inMatch && live() && game.id===flagsFor)
    refreshCard301(game.side==="w"?game.black:game.white);
},45000);
window.addEventListener("identityChanged",()=>{
  presenceEpoch++;
  checking=false;
  wasAway=false;
  royalCounts();
});
// A full navigation can fire visibilitychange while the document is being
// discarded. Don't start an away request during a match reload or quick tab switch.
let awayTimer99;
window.addEventListener("pagehide",()=>clearTimeout(awayTimer99));
document.addEventListener("visibilitychange",()=>{
  clearTimeout(awayTimer99);
  if(document.hidden){
    awayTimer99=setTimeout(()=>{if(document.hidden)royalCounts()},350);
    return;
  }
  lastInput=Date.now();
  // A quick tab switch that never posted an away pulse needs no extra write.
  if(wasAway || lastInput-lastPulse>=10000)royalCounts();
});

import {initRealms} from "./realms.js?v=82";
const seePlayer=initRealms(request,signedIn,honor);
window.openRatedCareer=seePlayer;
