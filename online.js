import { Chess } from "./assets/chess.mjs";
import { access, signedIn } from "./account.js?v=public1";
import { project, publishable } from "./config.js?v=public1";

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
  displayedAt = 0,
  poll,
  heartbeat,
  socket,
  refreshDue = false,
  busy = false,
  visible = false,
  epoch = 0,
  online = false;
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
    const result = await fetch(endpoint, {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        op,
        ...args,
        ...(!token ? { guest: guestKey() } : {}),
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
      schedule(150);
    }
    if (
      packet.event === "broadcast" &&
      packet.payload.event === "changed" &&
      packet.payload.payload?.v > game.version
    )
      schedule(100);
  };
  ws.onclose = () => {
    if (ws === socket) {
      clearInterval(heartbeat);
      online = false;
      schedule(1500);
    }
  };
}
function schedule(delay = online ? 12000 : 2300) {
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
        if (seq === epoch && visible) showGame(current, 0);
      } else showLobby({ ...data, period: args.period });
    } else showGame(data, Math.min(1500, (performance.now() - start) / 2));
  } catch (err) {
    if (seq !== epoch) return;
    retry = true;
    status(
      err.message === "Failed to fetch" || err.name === "AbortError"
        ? "Connection interrupted. Reconnect to check the position."
        : err.message,
    );
    if (board) paint();
  } finally {
    busy = false;
    const pending = queued;
    queued = null;
    if (pending && visible && pending.epoch === epoch) {
      run(pending.op, pending.args);
      return;
    }
    if (seq !== epoch && visible) {
      run("lobby");
      return;
    }
    schedule(refreshDue ? 100 : retry ? 3500 : undefined);
    refreshDue = false;
  }
}
function showLobby(data) {
  disconnect();
  game = board = null;
  window.inMatch = false;
  el("match").hidden = true;
  el("lobby").hidden = false;
  const { name, rating, stats } = data;
  el("identity").textContent =
    (name
      ? name + " · " + rating + " Elo"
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
  el("loginOnline").hidden = signedIn();
  el("rated").disabled = !name;
  el("casual").disabled = signedIn() && !name;
  el("period").value = data.period || "all";
  el("leaders").replaceChildren();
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
  const switched = next.id !== game?.id,
    changed = switched || game.version !== next.version;
  game = next;
  displayedAt = performance.now() - latency;
  el("match").hidden = false;
  el("lobby").hidden = true;
  if (!window.inMatch && live()) window.dispatchEvent(new Event("liveStart"));
  if (live()) el("roomCode").value = "";
  window.inMatch = !!live();
  if (game.result) disconnect();
  else if (switched || !socket || socket.readyState === 3) {
    try {
      watch(game.id);
    } catch {
      online = false;
    }
  }
  const myColor = game.side;
  if (changed) {
    selected = "";
    board = new Chess();
    for (const move of game.moves) board.move(move);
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
    : (myColor === "w" ? game.black : game.white) +
      " · " +
      sideName(myColor === "w" ? "b" : "w");
  if (game.waiting) el("myName").textContent = "Colors assigned at start";
  el("rules").textContent =
    (game.rated ? "Rated" : "Casual") +
    " · " +
    game.seconds / 60 +
    " min + " +
    game.inc +
    " sec";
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
          (game.rated ? " · " + (d >= 0 ? "+" : "") + d + " Elo" : ""));
    button(actions, "Back to lobby", () => run("lobby"));
    if (game.result !== "cancelled") {
      button(actions, "Offer rematch", () => act("rematch"));
      if (game.moves.length) button(actions, "Review game", review);
      button(actions, "Save PGN", download);
    }
  } else if (game.waiting) {
    el("gameStatus").textContent =
      game.kind === "queue"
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
    game.seconds + "+" + game.inc,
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
    clock.textContent =
      Math.floor(time / 60) + ":" + String(time % 60).padStart(2, "0");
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
function paint() {
  const root = el("liveBoard"),
    last = game.moves.at(-1);
  root.replaceChildren();
  el("upgrade").replaceChildren();
  const targets = selected
    ? board.moves({ verbose: true, square: selected })
    : [];
  for (let i = 0; i < 64; i++) {
    const j = game.side === "b" ? 63 - i : i,
      s = "abcdefgh"[j % 8] + (8 - (j >> 3)),
      p = board.get(s);
    const b = button(
      root,
      p ? glyph[p.color === "w" ? p.type.toUpperCase() : p.type] : "",
      () => tap(s),
    );
    b.className =
      "sq " +
      (((j >> 3) + (j % 8)) % 2 ? "dark" : "light") +
      (p?.color === "w" ? " white" : " black");
    b.dataset.square = s;
    if (last && [last.slice(0, 2), last.slice(2, 4)].includes(s))
      b.classList.add("last");
    if (selected === s) b.classList.add("selected");
    if (targets.some((m) => m.to === s)) b.classList.add("legal");
    b.setAttribute(
      "aria-label",
      s + (p ? " " + sideName(p.color) + " " + piece[p.type] : ""),
    );
    const label = document.createElement("span");
    label.className = "coord";
    label.textContent = s;
    b.append(label);
  }
}
function tap(square) {
  if (!live() || board.turn() !== game.side || (busy && runningOp !== "read"))
    return;
  if (board.get(square)?.color === game.side) {
    selected = square;
    paint();
    return;
  }
  if (!selected) return;
  const moves = board
    .moves({ square: selected, verbose: true })
    .filter((m) => m.to === square);
  const send = (m) =>
    run("move", { id: game.id, version: game.version, move: m.lan });
  if (moves.length === 1) send(moves[0]);
  else if (moves.length > 1) {
    el("upgrade").replaceChildren();
    for (const m of moves)
      button(el("upgrade"), piece[m.promotion], () => send(m));
  } else status("Choose a marked legal square.");
}
for (const [id, op] of [
  ["invite", "friend"],
  ["rated", "queue"],
  ["casual", "queue"],
]) {
  el(id).onclick = () => {
    const [seconds, inc] = el("pace").value.split("+").map(Number);
    run(op, { seconds, inc, rated: id === "rated" });
  };
}
el("saveHandle").onclick = () => run("profile", { name: el("handle").value });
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
  disconnect();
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
