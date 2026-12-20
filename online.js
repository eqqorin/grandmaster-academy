import { liveInput } from "./live-input.js?v=74";
import {importSeat,openUpdate,movePipe} from "./live-stream.js?v=73";
import {shareCard} from "./training.js?v=67";
import {setupContact} from "./contact.js?v=65";
import {setupClocks,formatClock} from "./clocks.js?v=69";
import {premoves} from "./premove.js?v=74";
import { Chess } from "./assets/chess.mjs";
import { access, signedIn } from "./account.js?v=cloud61";
import { project, publishable } from "./config.js?v=warm1";

import {rpc as profileRpc} from "./gallery.js?v=64";
const endpoint = project + "/functions/v1/academy-public";
// Co-locate the match handler with its database for the auth, budget and game calls.
const matchEndpoint = endpoint + "?forceFunctionRegion=us-east-1";
const pipe = movePipe(matchEndpoint.replace("https:", "wss:"));
let seat = null, signalWait = null;
const matchOps = new Set(["lobby", "queue", "friend", "join", "read", "move",
  "rematch", "cancel", "resign", "offer", "accept", "decline"]);
const el = (id) => document.getElementById(id);
const status = (text) => (el("netState").textContent = text);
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
let runningOp,
  queued,
  game,
  board,
  selected = "",
  choices = [],
  previewMove = "",
  preview = null,
  displayedAt = 0,
  poll,
  heartbeat,
  socket,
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
  lastPlayed = null,
  busy = false,
  visible = false,
  epoch = 0,
  online = false;
const chat=setupContact(request);
const clocks=setupClocks(id=>run("read",{id}),()=>run("lobby"));
const pre=premoves(el("liveBoard"));
const live = () => game && !game.result && !game.waiting;
const liveRoot = el("liveBoard");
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
export async function request(op, args = {}, controller = new AbortController()) {
  const token = await access(),
    headers = { apikey: publishable, "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const target = ["realm","kingdom"].includes(op) ? project+"/functions/v1/academy-kingdom"
      : matchOps.has(op) ? matchEndpoint : endpoint;
    const body = {
      op, ...args,
      ...(["read","join","queue"].includes(op) ? {stream:73} : {}),
      ...(!token || ["realm","kingdom"].includes(op) ? {guest:guestKey()} : {}),
    };
    const fast = op === "move" && pipe.send(body,token);
    if (fast) return await fast;
    const result = await fetch(target, {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      headers,
      signal: controller.signal,
      body: JSON.stringify(body),
    });
    const data = await result.json();
    if (!result.ok)
      throw Error(
        data.error === "Development access required"
          ? "Multiplayer is in private testing. Open the development server to play."
          : data.error || "Online service unavailable",
      );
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
  if (!visible || !game || game.result || version <= game.version) return;
  hintedVersion = Math.max(hintedVersion,version);
  if (!busy) readHint();
}
async function receiveChange(ws, packet) {
  const current = seat, prior = game;
  if (!current || !packet[prior.side] || packet.v !== prior.version + 1)
    return hint(packet.v);
  let next;
  try { next = await openUpdate(await current.keys,packet,prior); } catch {}
  if (ws !== socket || seat !== current || !visible || game?.id !== prior.id ||
      game.result || packet.v <= game.version) return;
  if (!next || game.version !== prior.version) return hint(packet.v);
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
    showGame(next,0);
    if (live() && board.turn() === game.side) {
      const reply = takeReply();
      if (reply) { sendMove(reply); return; }
    }
    schedule();
  } catch { schedule(0); }
}
function disconnect() {
  clearInterval(heartbeat);
  clearTimeout(poll);
  const old = socket;
  socket = null;
  refreshDue = false;
  hintedVersion = 0;
  lastHintRead = -Infinity;
  old?.close();
  online = false;
}
function watch(id) {
  disconnect();
  const channel = "realtime:academy:" + id;
  const ws = (socket = new WebSocket(
    project.replace("https:", "wss:") +
      "/realtime/v1/websocket?apikey=" +
      encodeURIComponent(publishable) +
      "&vsn=1.0.0",
  ));
  let counter = 0;
  const send = (topic, event, payload) =>
    ws.send(JSON.stringify({ topic, event, payload, ref: String(++counter) }));
  ws.onopen = () => {
    if (ws !== socket) return;
    send(channel, "phx_join", {
      config: {
        broadcast: { ack: false, self: false },
        presence: { enabled: false },
        postgres_changes: [],
        private: false,
      },
    });
    lastHeartbeat = performance.now();
    heartbeat = setInterval(() => {
      if (performance.now() - lastHeartbeat > 42000) {
        ws.close();
      } else if (ws.readyState === 1) send("phoenix", "heartbeat", {});
    }, 20000);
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
    if (packet.event === "phx_reply" && packet.payload.status === "ok") {
      online = true;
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
      clearInterval(heartbeat);
      online = false;
      // A blocked socket must not start a tight reconnect loop. Poll independently.
      nextSocketAt = performance.now() + reconnectDelay;
      reconnectDelay = Math.min(reconnectDelay * 2, 30000);
      schedule(game?.seconds >= 86400 ? 1500 : 750);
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
  if (visible && live() && board.turn() !== game.side)
    return online ? 2200 : 900;
  return online ? 4000 : 1200;
}
function schedule(delay = interval()) {
  clearTimeout(poll);
  if (!visible || !game || game.result) return;
  poll = setTimeout(() => {
    if (busy) refreshDue = true;
    else run("read", { id: game.id });
  }, delay);
}
function canSend() {
  return !busy || (runningOp === "read" && pendingRead?.id === game?.id && !queued);
}
async function run(op, args = {}) {
  if (busy) {
    if (op === "move" && canSend()) {
      // Only a same-game read may be superseded. Writes stay strictly serialized.
      pendingRead.controller.abort();
    } else {
      if (runningOp === "read" && op !== "read" && !queued) queued = { op, args, epoch };
      return;
    }
  }
  const ticket = ++flight;
  pendingRead = op === "read" ? { id: args.id, controller: new AbortController() } : null;
  if (pendingRead && hintedVersion > (game?.version ?? 0)) {
    lastHintRead = performance.now();
    hintedVersion = 0;
  }
  runningOp = op;
  busy = true;
  clearTimeout(poll);
  const seq = epoch,
    start = performance.now();
  let retry = false;
  if (op !== "read" && op !== "move") status("Connecting…");
  try {
    const network = request(op,args,pendingRead?.controller);
    const listen = seat && seat.id === args.id && (op === "move" || op === "read");
    let pushed = false;
    const data = await (listen ? Promise.race([network,new Promise(resolve => {
      signalWait = {id:args.id,op,move:args.move,resolve(update) {
        pushed = true;
        resolve(update);
      }};
    })]) : network);
    if (ticket !== flight || seq !== epoch || !visible) return;
    if (data.id && data.id === game?.id && data.version < game.version) return;
    if (["profile", "leaders", "lobby"].includes(op)) {
      if (data.active && op !== "leaders") {
        const current = await request("read", { id: data.active });
        if (seq === epoch && visible) { showGame(current, 0); if(!current.waiting)loadMatchFlags(current); }
      } else showLobby({ ...data, period: args.period });
    } else {
      const first = data.id !== game?.id;
      const joined = game?.waiting && !data.waiting;
      // A notification can arrive during an older background request. Its age
      // is unrelated to that request, especially during a blitz time scramble.
      showGame(data, pushed ? 0 : Math.min(1500, (performance.now() - start) / 2));
      if ((first || joined) && !data.waiting) loadMatchFlags(data);
    }
  } catch (err) {
    if (ticket !== flight || seq !== epoch || !visible) return;
    cancelPickup();
    pre.clear();
    retry = true;
    status(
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
    pendingRead = null;
    signalWait = null;
    busy = false;
    const pending = queued;
    queued = null;
    if (pending && visible && pending.epoch === epoch) {
      pre.clear();
      run(pending.op, pending.args);
      return;
    }
    if (seq !== epoch && visible) {
      run("lobby");
      return;
    }
    if(!retry && visible && live() && !preview && board.turn()===game.side){
      const reply=takeReply();
      if(reply){sendMove(reply);return;}
    }
    // The mover often receives their own notification before the POST completes.
    // Read again only if the response has not already confirmed that version.
    if (hintedVersion <= (game?.version ?? 0)) hintedVersion = 0;
    if (retry) schedule(op === "move" ? 200 : 3500);
    else if (refreshDue) schedule(0);
    else if (hintedVersion) readHint();
    else schedule();
    refreshDue = false;
  }
}
let gameFlags = {}, flagsFor = null;
async function loadMatchFlags(data) {
  const match = flagsFor = data.id;
  gameFlags = {};
  const flags = await window.academyFlags?.([data.white,data.black]) || {};
  if (match !== game?.id || flagsFor !== match || data.waiting) return;
  gameFlags = flags;
  const name = data.side === "w" ? data.black : data.white;
  el("opName").textContent = (window.academyFlag?.(flags[name])||"") + name + " · " + sideName(data.side==="w"?"b":"w");
}
let searchPreset = null;
export function prepareSearch({seconds,inc,rated}) {
  if (window.inMatch || (visible && game && !game.result)) return;
  searchPreset = {seconds,inc,rated};
  page("online");
}
function showLobby(data) {
  cancelPickup();
  releaseSeat();
  chat(null);
  pre.waiting(false);
  selected = "";
  disconnect();
  preview = null;
  game = board = null;
  window.inMatch = false;
  el("match").hidden = true;
  el("lobby").hidden = false;
  const { name, rating, stats } = data;
  el("identity").textContent =
    (name
      ? name + " · " + rating + " overall Elo"
      : signedIn()
        ? "Choose your player name"
        : "Guest · Unrated") +
    " · " +
    stats.wins +
    " wins · " +
    stats.draws +
    " draws · " +
    (stats.games - stats.wins - stats.draws) +
    " losses";
  el("setHandle").hidden = !signedIn();
  el("handle").value = name || "";
  el("profileLevelLabel").hidden=!!name;
  el("loginOnline").hidden = signedIn();
  clocks.lobby(data,signedIn());
  el("period").value = data.period || "all";
  let community=document.getElementById("communityCounts");
  if(!community){
    community=document.createElement("p");
    community.id="communityCounts";
    community.setAttribute("aria-live","polite");
    el("leaders").before(community);
  }
  community.textContent=el("royalOnline").textContent==="—"?el("royalCountStatus").textContent:el("royalOnline").textContent+" online · "+el("royalMatches").textContent+" live games · "+el("royalGames").textContent+" completed";
  el("leaders").replaceChildren();
  const labels=[];
  window.academyFlags?.(data.leaders.map(r=>r.handle)).then(flags=>{
    for(const [li,name] of labels)if(flags[name]) li.prepend(window.academyFlag(flags[name]));
  });
  for (const row of data.leaders) {
    const li = document.createElement("li");
    li.textContent =
      row.handle +
      " · " +
      row.rating +
      " Elo · " +
      row.points +
      " pts / " +
      row.played;
    const rank = el("leaders").children.length + 1;
    if (rank <= 10) {
      const title = document.createElement("strong");
      title.textContent = " · " + (["♛ The Immortal", "♜ Grand Elite", "♞ Royal Master"][rank - 1] || "✦ Ascendant");
      title.style.color = ["#d4a84f", "#aab9ce", "#c58b62"][rank - 1] || "#a78bfa";
      title.style.textShadow = "none";
      li.append(title);
    }
    labels.push([li,row.handle]);
    el("leaders").append(li);
  }
  if (!data.leaders.length)
    el("leaders").textContent = "No rated results in this period.";
  el("gamesList").replaceChildren();
  for (const item of data.history) {
    button(
      el("gamesList"),
      new Date(item.stamp).toLocaleDateString() +
        " · " +
        (item.white ? "White" : "Black") +
        " · " +
        item.result +
        " · " +
        item.reason,
      () => run("read", { id: item.id }),
    );
  }
  if (!data.history.length)
    el("gamesList").textContent = "Your completed games will appear here.";
  status(
    el("roomCode").value
      ? "Invitation ready. Select Join game to accept."
      : "Ready to play.",
  );
  if (searchPreset) {
    const {seconds, inc, rated} = searchPreset;
    searchPreset = null;
    clocks.choose(seconds,inc);
    const action = el(rated ? "rated" : "casual");
    status("Clock set. Select " + action.textContent + " to search for an opponent.");
    action.focus();
    action.scrollIntoView({block:"center"});
  }
}
// Keep the real history for repetition checks, PGN and review. Extend it only from
// authorized snapshots. Reloads and corrections rebuild from the server's full list.
function syncBoard(next) {
  const append = board && game?.id === next.id &&
    game.moves.length <= next.moves.length && game.moves.every((m, i) => m === next.moves[i]);
  if (!append) {
    board = new Chess();
    lastPlayed = null;
    notation = [];
  }
  try {
    for (let i = notation.length; i < next.moves.length; i++) {
      lastPlayed = board.move(next.moves[i]);
      notation.push((i % 2 ? "" : 1 + i / 2 + ". ") + lastPlayed.san);
    }
  } catch (err) {
    // Never use a partially applied suffix for play.
    board = new Chess();
    notation = [];
    lastPlayed = null;
    for (const uci of game?.moves || []) {
      lastPlayed = board.move(uci);
      const i = notation.length;
      notation.push((i % 2 ? "" : 1 + i / 2 + ". ") + lastPlayed.san);
    }
    throw err;
  }
}
function showGame(next, latency) {
  bindSeat(next);
  searchPreset = null;
  const hadPreview = !!preview;
  const switched = next.id !== game?.id,
    changed = switched || game.version !== next.version;
  if (changed) {
    syncBoard(next);
    lastHintRead = -Infinity;
  }
  preview = null;
  if (switched || next.result || next.waiting) {
    cancelPickup();
    pre.waiting(false);
  }
  const endedNow = !switched && !game.result && !!next.result;
  const opponentMoved = !switched && next.moves.length > game.moves.length;
  const paired = game?.waiting && !next.waiting && !next.result;
  game = next;
  chat(game);
  const waiting = game.waiting || game.result === "cancelled";
  el("boardPanel").hidden = waiting;
  el("match").classList.toggle("waitingRoom", waiting);
  el("clockInfo").hidden = waiting;
  displayedAt = performance.now() - latency;
  el("match").hidden = false;
  el("lobby").hidden = true;
  if (paired || switched) el("match").scrollIntoView({block:"start"});
  if (!window.inMatch && live() && game.seconds<86400) window.dispatchEvent(new Event("liveStart"));
  if (live()) {
    el("roomCode").value = "";
    el("invitationForm").classList.remove("incoming");
  }
  window.inMatch = !!live() && game.seconds<86400;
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
  if (changed || hadPreview) {
    selected = "";
    const lastMove = lastPlayed;
    if(endedNow && ["1-0","0-1"].includes(game.result)) window.academySound?.play(game.result===(game.side==="w"?"1-0":"0-1")?"win":"loss");
    else if(opponentMoved && lastMove && lastMove.color!==game.side) window.academySound?.play(lastMove.san.startsWith("O-O")?"castle":board.isCheck()?"check":lastMove.captured?"capture":"move");
    if (!waiting) paint();
    el("liveMoves").textContent = notation.join(" ");
    el("liveMoves").scrollTop = el("liveMoves").scrollHeight;
  }
  el("myName").textContent = "You · " + sideName(myColor);
  el("opName").textContent = game.waiting
    ? "Waiting for opponent"
    : (typeof flagsFor !== "undefined" && flagsFor===game.id ?
          (window.academyFlag?.(gameFlags[myColor === "w" ? game.black : game.white])||"") : "") +
        (myColor === "w" ? game.black : game.white) +
      " · " +
      sideName(myColor === "w" ? "b" : "w");
  if (game.waiting) el("myName").textContent = "Colors assigned at start";
  el("rules").textContent =
    (game.rated ? "Rated" : "Casual") +
    " · " +
    (game.pool?game.pool+" · ":"") + formatClock(game.seconds,game.inc);
  status(
    game.result
      ? "Game closed"
      : game.waiting
        ? "Connected · Waiting"
        : online
          ? "Live · Server clock"
          : "Connected · Synchronizing",
  );
  const actions = el("gameActions");
  actions.replaceChildren();
  if(game.seconds>=86400 && !game.result)button(actions,"Back to Daily games",()=>run("lobby"));
  const act = (op) => run(op, { id: game.id, version: game.version });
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
      if(board.isCheckmate())window.academyMate(board,el("liveBoard"),myColor,()=>act("rematch"),()=>run("lobby"),review,endedNow);
      button(actions, "Offer rematch", () => act("rematch"));
      if (game.moves.length) button(actions, "Review game", review);
      button(actions, "Save PGN", download);
      if(game.moves.length)window.dispatchEvent(new CustomEvent("completed68",{detail:{game,actions}}));
      button(actions,"Share result",()=>shareCard(game.result==="1/2-1/2"?"Draw":game.result==="1-0"?"White wins":"Black wins",game.reason+" · "+formatClock(game.seconds,game.inc),new URL('./?go=online',location.href).href,el("netState")));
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
        location.origin + location.pathname + "?play=guest#play=" + game.id;
    }
    if (game.invited) button(actions, game.kind==="friend"?"Accept challenge":"Accept rematch", () => act("join"));
    window.dispatchEvent(new CustomEvent("waiting66",{detail:game}));
    button(actions, "Cancel", () => act("cancel"));
  } else {
    el("gameStatus").textContent =
      (board.turn() === myColor ? "Your move" : "Opponent’s move") +
      (board.isCheck() ? " · Check" : "");
    if (game.offer === "received") {
      button(actions, "Accept draw", () => act("accept"));
      button(actions, "Decline draw", () => act("decline"));
    } else if (game.offer === "sent")
      button(actions, "Withdraw draw", () => act("decline"));
    else button(actions, "Offer draw", () => act("offer"));
    button(actions, "Resign", () => {
      if (confirm("Resign this game?")) act("resign");
    });
  }
  tick();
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
function review() {
  el("trainingSide").value=game.side;
  el("reviewPGN").value = pgn();
  page("gameReview");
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
function tick() {
  if (!visible || !game) return;
  if (preview && performance.now() - previewAt >= 500 && el("netState").textContent !== "Confirming move…")
    status("Confirming move…");
  for (const color of ["w", "b"]) {
    const clock = el(color === game.side ? "myTime" : "opTime"),
      running = live() && !preview && board.turn() === color;
    const ms =
      (color === "w" ? game.white_ms : game.black_ms) -
      (running ? performance.now() - displayedAt
        : preview && color === game.side ? previewAt - displayedAt : 0);
    const time = Math.max(0, Math.ceil(ms / 1000));
    const clockText = game.seconds>=86400 && time>=3600 ? Math.floor(time/86400)+"d "+Math.floor(time%86400/3600)+"h "+Math.floor(time%3600/60)+"m" : Math.floor(time / 60) + ":" + String(time % 60).padStart(2, "0");
    if (clock.textContent !== clockText) clock.textContent = clockText;
    clock.classList.toggle("running", !!running);
    clock.classList.toggle("low", !!running && time <= 10);
    if (
      running &&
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
setInterval(tick, 200);
function playComputer(){
  if (window.inMatch || game?.waiting || busy) return;
  if (el("ahistory").textContent.trim() && !confirm("Replace your current practice board with a new unrated Stockfish game?")) return;
  el("apos").value="start";
  el("aside").value="w";
  el("amode").value="engine";
  page("arena");
  el("areset").click();
  el("arena").scrollIntoView({block:"start"});
}
el("instantAI").onclick=el("galleryAI").onclick=playComputer;
function paint() {
  const position = preview || board;
  if(!position)return;
  const root = el("liveBoard"),
    last = preview ? previewMove : game.moves.at(-1);
  const flipped = game.side === "b";
  if (root.dataset.orientation !== String(flipped) || root.children.length !== 64) {
    root.replaceChildren();
    root.dataset.orientation = String(flipped);
  }
  el("upgrade").replaceChildren();
  const targets = selected ? choices : [];
  if (!game.result) root.querySelector(".mateCrown")?.remove();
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
    const squareClass = "sq " + (((j >> 3) + (j % 8)) % 2 ? "dark" : "light") + (p?.color === "w" ? " white" : " black") + (last && [last.slice(0, 2), last.slice(2, 4)].includes(s) ? " last" : "") + (selected === s ? " selected" : "") + (targets.some(m => m.to === s) ? " legal" : "");
    if (b.className !== squareClass) b.className = squareClass;
  }
  if(!live() || position.isGameOver())pre.waiting(false);
  else if(position.turn()!==game.side)pre.waiting(true);
}
function sendMove(m) {
  if (preview || !live() || board.turn() !== game.side || !canSend()) return;
  const candidate = new Chess(board.fen());
  const played = candidate.move(m.lan);
  preview = candidate;
  previewMove = played.lan;
  previewAt = performance.now();
  selected = "";
  run("move", { id: game.id, version: game.version, move: played.lan });
  paint();
  tick();
  window.academySound?.play(candidate.isCheck() ? "check" : played.captured ? "capture" : "move");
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
  const reply = pre.take(board,game.side,game.moves.length);
  if (!reply && partial && board.get(partial)?.color === game.side)
    selectPiece(partial);
  return reply;
}
function pressSquare(square) {
  if (!live() || !visible) return null;
  const g = preview || board, own = g.get(square)?.color === game.side;
  const waiting = g.turn() !== game.side;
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
  if (!live() || !visible || start.id !== game.id || start.side !== game.side) return;
  const g = preview || board, p = g.get(start.from);
  const delta = game.moves.length + Number(!!preview) - start.ply;
  // Acknowledging our preview doesn't change the displayed position. An opponent
  // reply during pickup may advance one ply. Validate the release on that board.
  if (delta < 0 || delta > Number(start.waiting) || !p ||
      p.color !== game.side || p.type !== start.type) return cancelSelection();
  if (square === start.from) return;
  if (start.own && g.get(square)?.color === game.side) return cancelSelection();
  if (g.turn() !== game.side) {
    if (start.own && pre.source() !== start.from) {
      pre.clear();
      tap(start.from);
    }
    if (pre.source() === start.from) tap(square);
    return;
  }
  if (preview || !canSend()) return;
  selectPiece(start.from);
  if (start.own && !choices.some(m=>m.to === square)) return unselect();
  tap(square);
}
function tap(square) {
  if(live() && (preview||board).turn()!==game.side){
    return pre.tap(preview||board,game.side,square,game.moves.length+(preview?2:1));
  }
  if (preview || !live() || board.turn() !== game.side || !canSend()) return;
  if (board.get(square)?.color === game.side) return selectPiece(square);
  if (!selected) return;
  const moves = choices.filter(m => m.to === square);
  if (moves.length === 1) sendMove(moves[0]);
  else if (moves.length > 1) {
    el("upgrade").replaceChildren();
    for (const m of moves)
      button(el("upgrade"), piece[m.promotion], () => sendMove(m));
  } else status("Choose a marked legal square.");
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
el("saveHandle").onclick = async () => {
 const name=el("handle").value.trim();
 if(el("profileLevelLabel").hidden)return run("profile",{name});
 const level=Number(el("profileLevel").value);
 if(!level)return status("Choose your chess level first.");
 if(busy)return;
 el("saveHandle").disabled=true;
 try{
  if(await profileRpc("academy_first_profile",{player_name:name,starting_rating:level},await access()))await run("lobby");
  else status("Check the username and email verification. If your name is taken, choose another.");
 }catch{status("Unable to create profile. Reopen Play to check your account.");}
 finally{el("saveHandle").disabled=false;}
};
el("period").onchange = () => run("leaders", { period: el("period").value });
el("join").onclick = () => {
  const id = idFrom(el("roomCode").value);
  if (!code.test(id)) {
    status("Paste a valid invitation.");
    return;
  }
  run("join", { id });
};
el("shareInvite").onclick = async () => {
  if (!game?.waiting || game.result || game.kind !== "friend") return;
  const id = game.id;
  try {
    await navigator.share({
      title: "Grandmaster Academy",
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
  game && !game.result ? run("read", { id: game.id }) : run("lobby");
window.addEventListener("identityChanged", () => {
  searchPreset = null;
  epoch++;
  releaseSeat();
  selected = "";
  disconnect();
  preview = null;
  game = board = null;
  window.inMatch = false;
  if (visible) run("lobby");
});
let rivalryTarget=null;
window.addEventListener("rivalry68",e=>{
 if(!window.inMatch&&code.test(e.detail)){rivalryTarget=e.detail;page("online");}
});
window.addEventListener("visit", ({ detail }) => {
  visible = detail === "online";
  if (!visible) searchPreset = null;
  if (visible) {
    el("period").value = "all";
    if(rivalryTarget){const id=rivalryTarget;rivalryTarget=null;run("read",{id});}
    else if (game && !game.result) run("read", { id: game.id });
    else run("lobby");
  } else if (!window.inMatch) {
    epoch++;
    releaseSeat();
    selected = "";
    disconnect();
    game = null;
  }
});
window.addEventListener("online", () => {
  nextSocketAt = 0;
  if (visible) el("reconnect").click();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && visible && game && !game.result) schedule(0);
});
function invitation() {
  if (location.hash.startsWith("#play=") && code.test(idFrom(location.hash))) {
    el("roomCode").value = idFrom(location.hash);
    el("invitationForm").classList.add("incoming");
    history.replaceState(null, "", location.pathname + location.search);
    page("online");
  } else if (location.search === "?play=guest" && !location.hash)
    page("online");
}
window.addEventListener("hashchange", invitation);
invitation();

 // Independent read-only rankings; never changes the current match.
let hallSequence = 0;
async function loadHall() {
  const seq = ++hallSequence;
  const list = el("hallLeaders"), msg = el("hallStatus");
  if (!list || !msg) return;
  msg.textContent = "Loading rankings…";
  list.replaceChildren(); el("royalPodium")?.replaceChildren();
  try {
    const period = el("hallPeriod").value;
    el("periodNote").textContent=period==="all"?"Ranked by overall Academy Elo. Each time category also has a separate rating.":period==="season"?"Monthly titles · #1 The Immortal · #2 Grand Elite · #3 Royal Master · #4–10 Ascendant":"One point per win, half a point per draw. Resets at midnight UTC "+(period==="week"?"on Monday.":"each day.");
    el("seasonRules").hidden=period!=="season";
    el("medalCase").replaceChildren();
    const data = await request("kingdom", {period});
    if (seq !== hallSequence) return;
    if (!Array.isArray(data.leaders)) throw Error("Invalid standings");
    const podium=el("royalPodium"); podium?.replaceChildren();
    for(const award of data.awards){
      const badge=document.createElement("span");
      badge.className="medal";
      badge.textContent="♛ "+award.month.slice(0,7)+" · #"+award.place+" · "+honor(award.place);
      el("medalCase").append(badge);
    }
    if(!data.leaders.length){
      for(let i=0;i<3;i++){
        const card=document.createElement("article");card.className="royal-podium rank-"+(i+1);
        const mark=document.createElement("div");mark.className="podium-crown";mark.textContent=["♛","♜","♞"][i];
        const title=document.createElement("span");title.className="hall-title";title.textContent=honor(i+1);
        const caption=document.createElement("small");caption.textContent="#"+(i+1)+" · Unclaimed";
        card.append(mark,title,caption);podium.append(card);
      }
    }
    const flags=await window.academyFlags?.(data.leaders.map(r=>r.handle))||{};
    if(seq!==hallSequence)return;
    data.leaders.forEach(row=>{
      const i=row.place-1;
      const li=document.createElement("li");
      const name=document.createElement("strong");
      name.textContent=(window.academyFlag?.(flags[row.handle])||"")+row.handle+(row.mine?" · You":"");li.value=row.place;li.classList.toggle("currentRank",row.mine);
      const title=document.createElement("span");
      title.textContent=honor(row.place);
      title.className="hall-title";
      const score=document.createElement("small");
      score.textContent=(period==="all"?row.rating+" Elo":row.points+" pts · "+row.rating+" Elo")+" · "+row.played+" games"+(row.medals?" · "+row.medals+" medals":"");
      const view=()=>seePlayer(row.handle);
      li.append(name,title,score);
      if(i>=3)button(li,"Games",()=>window.openAcademyPlayer(row.handle));
      if(i>=3)button(li,"View profile",view);
      if(i<3 && podium){ const card=document.createElement("article"); card.className="royal-podium rank-"+(i+1); card.classList.toggle("currentRank",row.mine); const crown=document.createElement("div"); crown.className="podium-crown"; crown.textContent=["♛","♜","♞"][i]; const rank=document.createElement("small");rank.textContent="#"+(i+1);card.append(crown,rank,name.cloneNode(true),title.cloneNode(true),score.cloneNode(true));button(card,"View profile",view);button(card,"Games",()=>window.openAcademyPlayer(row.handle));podium.append(card); } else list.append(li);
    });
    const me=data.leaders.find(r=>r.mine),cut=data.leaders.find(r=>r.place===10);
    msg.textContent=data.leaders.length?(me?"Your place · #"+me.place+(period==="season"&&me.place>10&&cut?" · "+(cut.points-me.points+1)+" more points to pass the current top ten cutoff":""):"Top players this period"):"No qualifying games yet. Play a rated match to open the standings.";
  } catch {
    if(seq===hallSequence) msg.textContent="Rankings unavailable. Select Refresh rankings to retry.";
  }
}
el("hallRefresh")?.addEventListener("click",loadHall);
el("hallPeriod")?.addEventListener("change",loadHall);
window.addEventListener("visit",e=>{if(e.detail==="hall")loadHall();});

function honor(place){
 return ["The Immortal","Grand Elite","Royal Master"][place-1] || (place<=10?"Ascendant":"");
}
const counters={online:"royalOnline",completed:"royalGames",active:"royalMatches"};
let checking=false;
async function royalCounts(){
 if(document.hidden||checking)return;
 checking=true;
 try{
 const d=await request("kingdom",{period:"pulse"});
 if(!Object.keys(counters).every(k=>Number.isSafeInteger(d[k])&&d[k]>=0))throw Error();
 for(const [key,id] of Object.entries(counters))el(id).textContent=d[key].toLocaleString();
 el("royalCountStatus").textContent="Active in the last 90 seconds · Updated "+new Date().toLocaleTimeString();
 if(el("communityCounts"))el("communityCounts").textContent=d.online+" online · "+d.active+" live games · "+d.completed+" completed";
 }catch{
 for(const id of Object.values(counters))el(id).textContent="—";
 el("royalCountStatus").textContent="Live counts unavailable. Retrying automatically.";
 if(el("communityCounts"))el("communityCounts").textContent="Live counts unavailable.";
 }finally{checking=false;}
}
royalCounts();setInterval(royalCounts,45000);
window.addEventListener("identityChanged",royalCounts);
document.addEventListener("visibilitychange",royalCounts);

import {initRealms} from "./realms.js?v=44";
const seePlayer=initRealms(request,signedIn,honor);
window.openRatedCareer=seePlayer;
