import {
  Chess,
  root,
  add,
  el,
  read,
  store,
  key,
  mount,
  paint,
  panel,
  nav,
  button,
  link,
  controls,
  sideName,
  progress,
  savePGN,
} from "./ui68.js?v=79";
import {
  ghostMove,
  historyData,
  rescueURL,
  validatePosition,
  positions,
  remember,
} from "./profile68.js?v=79";
const stages = [
  ["The Squire", 0, 2, 0.82],
  ["The Outrider", 1, 3, 0.6],
  ["The Warden", 3, 4, 0.4],
  ["The Marshal", 5, 5, 0.22],
  ["The Regent", 8, 7, 0.12],
  ["The Crown", 12, 9, 0.04],
  ["The Grandmaster", 20, 12, 0],
];
let version = 0,
  worker,
  timer,
  rescue = null,
  reviewed = [];
export function stopPractice() {
  version++;
  worker?.terminate();
  worker = null;
  clearTimeout(timer);
}
function gotoRescue(list) {
  if (window.inMatch) return;
  rescue = { list };
  page("rescueGame");
}
export function openRescue(fen) {
  rescue = { link: validatePosition(fen) };
  page("rescueGame");
}
function fallback(r, msg) {
  const b = panel(r);
  add(b, "p", msg);
  nav(b, "Review a game", "gameReview", true);
  nav(b, "Play online", "online");
}
function shareSetup(r, list) {
  if (!list.length)
    return fallback(r, "Pick a position before the game ended.");
  let choice = list.length - 1;
  function draw() {
    const ui = mount("rescueGame"),
      pos = list[choice],
      g = new Chess(pos.fen);
    ui.turn.textContent = sideName(g.turn()) + " to move";
    paint(ui, g, g.turn() === "b");
    add(ui.right, "h3", "Can your friend save it?");
    add(
      ui.right,
      "p",
      "Choose a turning point. Your friend must survive six moves against Stockfish, win or draw. This is an unrated challenge.",
    );
    const select = add(ui.right, "select");
    select.setAttribute("aria-label", "Starting move");
    list.forEach((x, i) =>
      select.add(
        new Option(
          "Before move " + x.number + (x.label ? " · " + x.label : ""),
          String(i),
        ),
      ),
    );
    select.value = choice;
    select.onchange = () => {
      choice = Number(select.value);
      draw();
    };
    add(
      ui.right,
      "small",
      "Anyone with this link can see this position. It omits the players, chat and move history.",
    );
    link(
      ui.right,
      "Share rescue",
      rescueURL(pos.fen),
      "Can you survive six moves from this position?",
    );
    button(
      ui.right,
      "Try it myself",
      () => start("rescueGame", { fen: pos.fen }),
      true,
    );
  }
  draw();
}
export async function practice(id) {
  stopPractice();
  const ticket = version,
    r = root(id);
  r.replaceChildren();
  if (id === "adventure") {
    const n = read("campaign", 0);
    const box = panel(r);
    add(
      box,
      "h3",
      n === stages.length ? "Campaign complete" : "The road to the crown",
    );
    add(
      box,
      "p",
      "Win as White to unlock the next opponent. Each level increases engine depth and reduces random replies. Your progress saves on this device.",
    );
    progress(box, n, stages.length);
    add(box, "small", n + " / " + stages.length + " opponents defeated");
    stages.forEach(([name, skill, depth], i) => {
      const row = add(box, "div", "", "row68");
      const text = add(row, "div");
      add(text, "strong", i + 1 + " · " + name);
      add(text, "small", "Depth " + depth + " · Engine skill " + skill);
      if (i <= n)
        button(
          row,
          i < n ? "Replay" : "Challenge",
          () => start(id, { stage: i }),
          i === n,
        );
      else add(row, "small", "Locked");
    });
    return;
  }
  if (id === "rescueGame" && rescue) {
    const what = rescue;
    rescue = null;
    if (what.link) return start(id, { fen: what.link });
    return shareSetup(r, what.list);
  }
  r.textContent = "Loading your games…";
  const history = await historyData();
  if (ticket !== version) return;
  r.replaceChildren();
  if (id === "ghost") {
    const dna = history.dna;
    if (!dna.count)
      return fallback(
        r,
        "Your ghost needs moves. Play online or review a PGN and choose Add to Chess DNA.",
      );
    const box = panel(r);
    add(box, "h3", "Play your own habits");
    add(
      box,
      "p",
      dna.identity +
        " · " +
        dna.count +
        " moves from " +
        dna.games +
        " game samples.",
    );
    add(
      box,
      "p",
      "The ghost repeats moves you played from familiar positions. Elsewhere it samples legal moves using your piece choices, checks, center play, castling and captures. It is a simulation, with no rating.",
    );
    const sel = add(box, "select");
    sel.setAttribute("aria-label", "Your color");
    sel.add(new Option("Play as White", "w"));
    sel.add(new Option("Play as Black", "b"));
    sel.value = dna.white > dna.black ? "b" : "w";
    button(
      box,
      "Play my ghost",
      () => start(id, { dna, side: sel.value }),
      true,
    );
    nav(box, "See Chess DNA", "chessDNA");
    return;
  }
  const losses = history.history.filter(
    (g) => g.result === (g.white ? "0-1" : "1-0"),
  );
  if (!losses.length)
    return fallback(
      r,
      "Choose a finished loss from Play online or open Game review and select a position to share.",
    );
  const box = panel(r);
  add(
    box,
    "p",
    "Pick one of your recent losses and send only the position you want a friend to rescue.",
  );
  for (const g of losses)
    button(
      box,
      new Date(g.stamp).toLocaleDateString() +
        " · " +
        (g.white ? "White" : "Black") +
        " · " +
        g.moves.length +
        " half-moves",
      () => shareSetup(r, positions(g)),
    );
}
function start(id, options) {
  stopPractice();
  const ticket = version;
  const { stage, dna, fen } = options,
    g = new Chess(fen),
    side = options.side || g.turn();
  const ui = mount(id),
    title = dna ? "Your ghost" : fen ? "Rescue My Game" : stages[stage][0];
  const score = add(ui.right, "h3", title),
    message = add(ui.right, "p"),
    status = add(ui.right, "small");
  const controlsBox = controls(ui.right),
    line = add(ui.right, "p", "", "line68");
  let finished = false,
    playerMoves = 0,
    flipped = side === "b";
  const current = () => version === ticket && !window.inMatch;
  const review = () => window.academyReview(g.pgn(), side);
  let outcome;
  function draw(announce = false) {
    const mine = side === g.turn();
    ui.turn.textContent = finished
      ? "Finished"
      : mine
        ? "Your move · " + sideName(side) + (g.isCheck() ? " in check" : "")
        : title + " to move";
    paint(ui, g, flipped, mine && !finished ? (m) => play(m) : null);
    if (outcome) window.academyResult({
      position: g, board: ui.board, side, ...outcome, announce,
      replay: () => start(id, options), review,
      alternate: wonStage() && stage + 1 < stages.length
        ? ["Next opponent", () => start(id, { stage: stage + 1 })]
        : ["Back", () => practice(id)],
    });
    line.textContent = g.history().join(" ");
    line.scrollTop = line.scrollHeight;
    if (fen && !finished)
      message.textContent =
        "Survive six moves · " +
        playerMoves +
        "/6. A move counts after the engine replies.";
  }
  function wonStage() {
    return stage !== undefined && outcome?.reason === "Checkmate" && g.turn() !== side;
  }
  function end(text, won = false) {
    finished = true;
    message.textContent = text;
    status.textContent = "Unrated · No change to Elo";
    outcome = window.academyOutcome(g);
    if (won && stage !== undefined && stage >= read("campaign", 0)) {
      if (!store("campaign", stage + 1))
        status.textContent =
          "Storage unavailable. Progress could not be saved.";
      else if (stage + 1 < stages.length)
        button(
          controlsBox,
          "Next opponent",
          () => start(id, { stage: stage + 1 }),
          true,
        );
    }
    if (g.history().length) {
      g.header(
        "Event",
        title,
        "White",
        side === "w" ? "Player" : title,
        "Black",
        side === "b" ? "Player" : title,
        "Result",
        outcome?.result || "*",
      );
      button(controlsBox, "Review game", review);
      savePGN(controlsBox, g, "Academy-practice");
    }
    draw(true);
  }
  function play(m) {
    if (!current() || finished) return;
    const player = g.turn() === side;
    g.move(m.lan);
    if (player) playerMoves++;
    window.academySound?.play(m.captured ? "capture" : "move");
    if (g.isCheckmate())
      return end(
        player ? "Checkmate · You won" : "Checkmate · " + title + " won",
        player,
      );
    if (g.isDraw()) return end(fen ? "Rescued · Draw" : "Draw · Try again");
    if (fen && !player && playerMoves >= 6)
      return end("Rescued · You survived six moves.");
    draw();
    if (g.turn() !== side) reply();
  }
  function reply() {
    if (!current() || finished || g.turn() === side) return;
    if (dna) {
      const pick = ghostMove(g, dna);
      status.textContent = pick.exact
        ? "A move from your games"
        : "A move based on your tendencies";
      timer = setTimeout(() => play(pick.move), 450);
      return;
    }
    const [, skill, depth, random] = fen ? ["", 6, 7, 0] : stages[stage],
      legal = g.moves({ verbose: true });
    if (Math.random() < random) {
      timer = setTimeout(
        () => play(legal[Math.floor(Math.random() * legal.length)]),
        380,
      );
      return;
    }
    status.textContent = "Stockfish is thinking…";
    const fail = () => {
      if (!current()) return;
      worker?.terminate();
      clearTimeout(timer);
      status.textContent = "Engine unavailable.";
      button(controlsBox, "Retry engine", (b) => {
        b.remove();
        reply();
      });
    };
    try {
      const w = (worker = new Worker("./assets/stockfish.js"));
      timer = setTimeout(fail, 20000);
      w.onerror = fail;
      w.onmessage = (e) => {
        if (!current() || w !== worker) return;
        const s = String(e.data);
        if (s === "uciok") {
          w.postMessage("setoption name Skill Level value " + skill);
          w.postMessage("isready");
        } else if (s === "readyok") {
          w.postMessage("position fen " + g.fen());
          w.postMessage("go depth " + depth);
        } else if (s.startsWith("bestmove ")) {
          const m = legal.find((m) => m.lan === s.split(" ")[1]);
          if (!m) return fail();
          w.terminate();
          worker = null;
          clearTimeout(timer);
          status.textContent = "Stockfish · " + m.san;
          play(m);
        }
      };
      w.postMessage("uci");
    } catch {
      fail();
    }
  }
  button(controlsBox, "Flip", () => {
    flipped = !flipped;
    draw();
  });
  button(controlsBox, "Restart", () => {
    if (
      !g.history().length ||
      finished ||
      confirm("Restart this practice game?")
    )
      start(id, options);
  });
  button(controlsBox, "Back", () => {
    if (!g.history().length || finished || confirm("Leave this practice game?"))
      practice(id);
  });
  if (fen)
    link(
      ui.right,
      "Share rescue",
      rescueURL(fen),
      "Try this rescue challenge.",
    );
  if (!fen)
    message.textContent = dna
      ? "Find the patterns in your own play."
      : "Win by checkmate to advance.";
  draw();
  if (g.turn() !== side) reply();
}
window.addEventListener("completed68", ({ detail: { game, actions } }) => {
  const side = game.side,
    history = { moves: game.moves, white: side === "w" };
  remember(new Chess().fen(), game.moves, side);
  if (game.result === (side === "w" ? "0-1" : "1-0"))
    button(actions, "Rescue My Game", () => gotoRescue(positions(history)));
});
window.addEventListener("review66", ({ detail }) => {
  reviewed = detail;
  const bar = el("reviewActions68");
  bar.replaceChildren();
  button(bar, "Add to Chess DNA", (b) => {
    const ok = remember(
      reviewed[0].fen,
      reviewed.map((r) => r.played),
      el("trainingSide").value,
    );
    b.textContent = ok ? "Saved to Chess DNA" : "Storage unavailable";
  });
  button(bar, "Rescue My Game", () => {
    const rows = reviewed
      .filter((r) => r.fen.split(" ")[1] === el("trainingSide").value)
      .map((r) => ({
        fen: r.fen,
        number: r.number,
        label: r.san,
        loss: r.loss,
      }));
    if (!rows.length) throw Error("Choose the side with moves.");
    const best = rows.reduce((a, b) => (a.loss > b.loss ? a : b));
    gotoRescue([...rows.filter((x) => x !== best), best]);
  });
});
