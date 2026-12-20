import {setupClocks,formatClock} from "./clocks.js?v=64";
import {premoves} from "./premove.js?v=61";
import { Chess } from "./assets/chess.mjs";
import { access, signedIn } from "./account.js?v=cloud61";
import { project, publishable } from "./config.js?v=warm1";

import {rpc as profileRpc} from "./gallery.js?v=64";
const endpoint = project + "/functions/v1/academy-public";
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
  preview = null,
  displayedAt = 0,
  poll,
  heartbeat,
  socket,
  refreshDue = false,
  busy = false,
  visible = false,
  epoch = 0,
  online = false;
const clocks=setupClocks(id=>run("read",{id}),()=>run("lobby"));
const pre=premoves(el("liveBoard"));
const live = () => game && !game.result && !game.waiting;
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
async function request(op, args = {}) {
  const token = await access(),
    headers = { apikey: publishable, "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 14000);
  try {
    const result = await fetch(["realm","kingdom"].includes(op)?project+"/functions/v1/academy-kingdom":endpoint, {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        op,
        ...args,
        ...(!token || ["realm","kingdom"].includes(op) ? { guest: guestKey() } : {}),
      }),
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
// WebSocket messages are only refresh hints. Positions and clocks always come from the server.
function disconnect() {
  clearInterval(heartbeat);
  clearTimeout(poll);
  const old = socket;
  socket = null;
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
    heartbeat = setInterval(() => {
      if (ws.readyState === 1) send("phoenix", "heartbeat", {});
    }, 22000);
  };
  ws.onmessage = (e) => {
    if (ws !== socket) return;
    let packet;
    try {
      packet = JSON.parse(e.data);
    } catch {
      return;
    }
    if (packet?.topic !== channel || !packet.payload) return;
    if (packet.event === "phx_reply" && packet.payload.status === "ok") {
      online = true;
      if (busy) refreshDue = true; else schedule(150);
    }
    if (
      packet.event === "broadcast" &&
      packet.payload.event === "changed" &&
      packet.payload.payload?.v > game.version
    )
      { if (busy) refreshDue = true; else schedule(100); }
  };
  ws.onclose = () => {
    if (ws === socket) {
      clearInterval(heartbeat);
      online = false;
      schedule(1500);
    }
  };
}
function schedule(delay = game?.seconds>=86400 ? 60000 : online ? 4000 : 1200) {
  clearTimeout(poll);
  if (!visible || !game || game.result) return;
  poll = setTimeout(() => {
    if (busy) refreshDue = true;
    else run("read", { id: game.id });
  }, delay);
}
async function run(op, args = {}) {
  if (busy) {
    if (runningOp === "read" && op !== "read") queued = { op, args, epoch };
    return;
  }
  runningOp = op;
  busy = true;
  clearTimeout(poll);
  const seq = epoch,
    start = performance.now();
  let retry = false;
  if (op !== "read") status("Connecting…");
  try {
    const data = await request(op, args);
    if (seq !== epoch || !visible) return;
    if (["profile", "leaders", "lobby"].includes(op)) {
      if (data.active && op !== "leaders") {
        const current = await request("read", { id: data.active });
        if (seq === epoch && visible) { showGame(current, 0); if(!current.waiting)loadMatchFlags(current); }
      } else showLobby({ ...data, period: args.period });
    } else {
      const first = data.id !== game?.id;
      const joined = game?.waiting && !data.waiting;
      showGame(data, Math.min(1500, (performance.now() - start) / 2));
      if (first && op === "queue") scheduleWarmup(data);
      if ((first || joined) && !data.waiting) loadMatchFlags(data);
    }
  } catch (err) {
    if (seq !== epoch) return;
    pre.clear();
    retry = true;
    status(
      err.message === "Failed to fetch" || err.name === "AbortError"
        ? "Connection interrupted. Reconnect to check the position."
        : err.message,
    );
    preview = null;
    if (board) paint();
  } finally {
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
      const reply=pre.take(board,game.side,game.moves.length);
      if(reply){sendMove(reply);return;}
    }
    schedule(refreshDue ? 100 : retry ? 3500 : undefined);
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
function showLobby(data) {
  pre.waiting(false);
  stopPractice();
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
}
function showGame(next, latency) {
  const hadPreview = !!preview;
  preview = null;
  const switched = next.id !== game?.id,
    changed = switched || game.version !== next.version;
  if(switched || next.result || next.waiting)pre.waiting(false);
  const endedNow = !switched && !game.result && !!next.result;
  const opponentMoved = !switched && next.moves.length > game.moves.length;
  const paired = game?.waiting && !next.waiting && !next.result;
  if (switched || practice && (!next.waiting || next.result)) stopPractice();
  game = next;
  el("warmControls").hidden = !(
    game.seconds<86400 && game.kind === "queue" &&
    game.waiting &&
    !game.result
  );
  if (paired) el("match").scrollIntoView({ block: "start" });
  displayedAt = performance.now() - latency;
  el("match").hidden = false;
  el("lobby").hidden = true;
  if (!window.inMatch && live() && game.seconds<86400) window.dispatchEvent(new Event("liveStart"));
  if (live()) el("roomCode").value = "";
  window.inMatch = !!live() && game.seconds<86400;
  if (game.result) disconnect();
  else if (switched || !socket || socket.readyState === 3) {
    try {
      watch(game.id);
    } catch {
      online = false;
    }
  }
  const myColor = game.side;
  if (changed || hadPreview) {
    selected = "";
    board = new Chess();
    for (const move of game.moves) board.move(move);
    const lastMove=board.history({verbose:true}).at(-1);
    if(endedNow && ["1-0","0-1"].includes(game.result)) window.academySound?.play(game.result===(game.side==="w"?"1-0":"0-1")?"win":"loss");
    else if(opponentMoved && lastMove && lastMove.color!==game.side) window.academySound?.play(lastMove.san.startsWith("O-O")?"castle":board.isCheck()?"check":lastMove.captured?"capture":"move");
    paint();
    el("liveMoves").textContent = board
      .history()
      .map((s, i) => (i % 2 ? "" : 1 + i / 2 + ". ") + s)
      .join(" ");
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
  el("sharing").hidden = true;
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
    }
  } else if (game.waiting) {
    el("gameStatus").textContent =
      game.kind === "queue" && game.seconds>=86400 ? "Daily search active for up to seven days. You can leave this page." : game.kind === "queue"
        ? game.rated
          ? "Finding a similar rating…"
          : "Searching for a player on this clock… Up to 2 minutes."
        : game.kind === "friend"
          ? "Send your friend this link"
          : game.invited
            ? "Rematch requested"
            : "Waiting for rematch";
    if (game.kind === "friend") {
      el("sharing").hidden = false;
      el("shareUrl").value =
        location.origin + location.pathname + "?play=guest#play=" + game.id;
    }
    if (game.invited) button(actions, "Accept rematch", () => act("join"));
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
  for (const color of ["w", "b"]) {
    const clock = el(color === game.side ? "myTime" : "opTime"),
      running = live() && board.turn() === color;
    const ms =
      (color === "w" ? game.white_ms : game.black_ms) -
      (running ? performance.now() - displayedAt : 0);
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
// This board never enters the network, game history or rating pipeline.
let practice = null,
  botTimer, warmTimer;
function scheduleWarmup(next) {
  clearTimeout(warmTimer);
  if (next.seconds>=86400 || !next.waiting || next.rated || next.kind!=="queue" || !el("autoWarm").checked) return;
  const id=next.id;
  warmTimer=setTimeout(()=>{
    if (visible && game?.id===id && game.waiting && !game.rated &&
        !game.result && !practice && el("autoWarm").checked) el("practiceToggle").click();
  },8000);
}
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
function stopPractice() {
  clearTimeout(warmTimer);
  clearTimeout(botTimer);
  practice = null;
  selected = "";
  el("warmStatus").textContent = "";
  el("practiceToggle").textContent = "Play AI while waiting";
  el("liveBoard").setAttribute("aria-label", "Online chess");
}
el("practiceToggle").onclick = () => {
  if (!game?.waiting || game.result || game.kind !== "queue") return;
  const start = !practice || practice.isGameOver();
  stopPractice();
  if (start) {
    practice = new Chess();
    el("liveBoard").setAttribute(
      "aria-label",
      "Unrated practice against computer",
    );
    el("practiceToggle").textContent = "Stop practice";
    el("match").scrollIntoView({ block: "start" });
  }
  paint();
};
function practiceMove(move) {
  const position = practice;
  if (!position || position.isGameOver()) return;
  const played = position.move(move);
  window.academySound?.play(position.isCheckmate() ? (position.turn()==="b"?"win":"loss") : played.san.startsWith("O-O")?"castle":position.isCheck() ? "check" : played.captured ? "capture" : "move");
  selected = "";
  paint();
  if (position.turn() === "b" && !position.isGameOver()) {
    botTimer = setTimeout(() => {
      if (practice !== position || !game?.waiting || game.result) return;
      const value = { p: 1, n: 3, b: 3, r: 5, q: 9 };
      let best,
        score = -Infinity;
      for (const m of position.moves({ verbose: true })) {
        position.move(m);
        const loss = Math.max(
          0,
          ...position
            .moves({ verbose: true })
            .map((x) => value[x.captured] || 0),
        );
        const points = position.isCheckmate()
          ? 100
          : (value[m.captured] || 0) +
            (m.promotion ? value[m.promotion] - 1 : 0) -
            loss +
            Math.random();
        position.undo();
        if (points > score) {
          score = points;
          best = m;
        }
      }
      practiceMove(best);
    }, 320);
  }
}
function paint() {
  const position = practice || preview || board;
  if(!position)return;
  if (practice) {
    const done = position.isGameOver();
    const message = position.isCheckmate()
      ? position.turn() === "b"
        ? "You won"
        : "Computer won"
      : done
        ? "Draw"
        : position.turn() === "w"
          ? "Your move"
          : "Computer thinking…";
    el("warmStatus").textContent =
      "AI warm-up · Unrated · " + message + " · Still searching";
    if (done) el("practiceToggle").textContent = "Practice again";
  }

  const root = el("liveBoard"),
    last = practice
      ? practice.history({ verbose: true }).at(-1)?.lan
      : preview ? preview.history({verbose:true}).at(-1)?.lan : game.moves.at(-1);
  const flipped = !practice && game.side === "b";
  if (root.dataset.orientation !== String(flipped) || root.children.length !== 64) {
    root.replaceChildren();
    root.dataset.orientation = String(flipped);
  }
  el("upgrade").replaceChildren();
  const targets = selected
    ? position.moves({ verbose: true, square: selected })
    : [];
  for (let i = 0; i < 64; i++) {
    const j = !practice && game.side === "b" ? 63 - i : i,
      s = "abcdefgh"[j % 8] + (8 - (j >> 3)),
      p = position.get(s);
    const signature = p ? p.color + p.type : "-";
    const b = root.children[i] || button(root, "", () => tap(s));
    if(!game.result && b.querySelector)b.querySelector(".mateCrown")?.remove();
    if (b.dataset.pieceSignature !== signature) {
      b.textContent = p ? glyph[p.color === "w" ? p.type.toUpperCase() : p.type] : "";
      b.dataset.pieceSignature = signature;
      const label = document.createElement("span");
      label.className = "coord";
      label.textContent = s;
      b.append(label);
    }
    const squareClass = "sq " + (((j >> 3) + (j % 8)) % 2 ? "dark" : "light") + (p?.color === "w" ? " white" : " black") + (last && [last.slice(0, 2), last.slice(2, 4)].includes(s) ? " last" : "") + (selected === s ? " selected" : "") + (targets.some(m => m.to === s) ? " legal" : "");
    if (b.className !== squareClass) b.className = squareClass;
    b.dataset.square = s;

    b.setAttribute(
      "aria-label",
      s + (p ? " " + sideName(p.color) + " " + piece[p.type] : ""),
    );
  }
  if(!live() || practice || position.isGameOver())pre.waiting(false);
  else if(position.turn()!==game.side)pre.waiting(true);
}
function sendMove(m) {
    if (preview || !live() || board.turn() !== game.side || (busy && runningOp !== "read")) return;
    if (!busy) {
      const candidate = new Chess(board.fen());
      const played = candidate.move(m.lan);
      window.academySound?.play(candidate.isCheck() ? "check" : played.captured ? "capture" : "move");
      preview = candidate;
      selected = "";
      paint();
    }
    run("move", { id: game.id, version: game.version, move: m.lan });
}
function tap(square) {
  if (practice) {
    const current = practice;
    if (current.turn() !== "w" || current.isGameOver()) return;
    if (current.get(square)?.color === "w") {
      selected = square;
      paint();
      return;
    }
    if (!selected) return;
    const choices = current
      .moves({ square: selected, verbose: true })
      .filter((m) => m.to === square);
    if (choices.length === 1) practiceMove(choices[0]);
    else if (choices.length) {
      el("upgrade").replaceChildren();
      for (const m of choices)
        button(el("upgrade"), piece[m.promotion], () => {
          if (practice === current) practiceMove(m);
        });
    }
    return;
  }
  if(live() && (preview||board).turn()!==game.side){
    return pre.tap(preview||board,game.side,square,game.moves.length+(preview?2:1));
  }
  if (preview || !live() || board.turn() !== game.side || (busy && runningOp !== "read"))
    return;
  if (board.get(square)?.color === game.side) {
    selected = square;
    const targets = new Set(board.moves({square:selected,verbose:true}).map(m=>m.to));
    for (const b of el("liveBoard").querySelectorAll(".sq")) {
      b.classList.toggle("selected",b.dataset.square===selected);
      b.classList.toggle("legal",targets.has(b.dataset.square));
    }
    el("upgrade").replaceChildren();
    return;
  }
  if (!selected) return;
  const moves = board
    .moves({ square: selected, verbose: true })
    .filter((m) => m.to === square);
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
  epoch++;
  stopPractice();
  disconnect();
  preview = null;
  game = board = null;
  window.inMatch = false;
  if (visible) run("lobby");
});
window.addEventListener("visit", ({ detail }) => {
  visible = detail === "online";
  if (visible) {
    el("period").value = "all";
    if (game && !game.result) run("read", { id: game.id });
    else run("lobby");
  } else if (!window.inMatch) {
    epoch++;
    stopPractice();
    disconnect();
    game = null;
  }
});
window.addEventListener("online", () => {
  if (visible) el("reconnect").click();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && visible && game && !game.result) schedule(0);
});
function invitation() {
  if (location.hash.startsWith("#play=") && code.test(idFrom(location.hash))) {
    el("roomCode").value = idFrom(location.hash);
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
