import {onDashboard} from "./bindings218.js";
import { puzzles } from "./library-data.js?v=76";
import { addPosters } from "./posters.js?v=91";
// Private practice and public voting are separate. Only a fixed public puzzle can be shared.
import { Chess } from "./assets/chess.mjs";
import { signedIn } from "./account.js?v=220";
import { request } from "./online.js?v=125";
import { drills, complete, record, shareCard } from "./training.js?v=123";
import {
  today,
  dateKey,
  patterns,
  focusOptions,
  pool,
  publicCard,
  schedule,
  saveRound,
  posKey,
} from "./comeback.js?v=67";
const el = (id) => (globalThis.academyViews ?? document).getElementById(id + "67");
const key = "gm-three-v1:" + (window.academyLocalProfile || "guest");
const board = el("board"),
  actions = el("actions"),
  note = (msg) => (el("feedback").textContent = msg);
const type = "kqrbnp",
  names = ["king", "queen", "rook", "bishop", "knight", "pawn"];
function add(root, tag, text, cls) {
  const n = document.createElement(tag);
  n.textContent = text;
  if (cls) n.className = cls;
  root.append(n);
  return n;
}
function button(root, label, action, cls) {
  const b = add(root, "button", label, cls);
  b.type = "button";
  b.onclick = action;
  return b;
}
function read() {
  try {
    const s = JSON.parse(localStorage.getItem(key));
    if (
      Array.isArray(s?.history) &&
      Array.isArray(s.memory) &&
      s.focus in focusOptions
    )
      return s;
  } catch {}
  return { history: [], memory: [], level: 800, focus: "auto" };
}
let data = read(),
  bank,
  active = false,
  run,
  index = 0,
  from = "",
  game,
  card,
  attempt,
  waiting = false,
  timer,
  generation = 0,
  linkDay = null,
  pendingLink = null;
// First-move time is a personal comparison only. Exclude navigation, opponent animations and time with the tab hidden.
let thinking = null;
function resumeClock() {
  if (
    thinking === null &&
    active &&
    attempt &&
    run &&
    !run.results[index] &&
    index < run.cards.length &&
    !attempt.first &&
    !attempt.help &&
    !(globalThis.academyViews ?? document).getElementById("pa97") &&
    !document.hidden
  )
    thinking = performance.now();
}
function pauseClock() {
  if (thinking === null) return;
  attempt.ms = (attempt.ms || 0) + Math.max(0, performance.now() - thinking);
  thinking = null;
  save();
}
document.addEventListener("visibilitychange", () =>
  document.hidden ? pauseClock() : resumeClock(),
);
window.addEventListener("pagehide", pauseClock);
window.addEventListener("pageshow", resumeClock);
window.addEventListener("trioAnalysis97", () => {
  pauseClock();
  (globalThis.academyViews ?? document).getElementById("pa97")?.addEventListener("close",resumeClock,{once:true});
});
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    el("storage").textContent = "";
  } catch {
    el("storage").textContent =
      "Storage unavailable. This session will only last until you reload.";
  }
}
const shareURL = (d) => new URL("./?pick=" + dateKey(d), location.href).href;
function buttonsForShare(root, d) {
  const box = add(root, "div", "", "share67");
  button(box, "Challenge a friend", async () => {
    const url = shareURL(d);
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Grandmaster Academy",
          text: "We get the same position. Which move would you play?",
          url,
        });
        return;
      } catch (e) {
        if (e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      status.textContent = "Puzzle link copied.";
    } catch {
      const field = box.querySelector("input") || add(box, "input", "");
      field.value = url;
      field.readOnly = true;
      field.setAttribute("aria-label", "Puzzle link");
      field.select();
      status.textContent = "Copy this puzzle link.";
    }
  });
  const status = add(box, "small", "Only the shared board is included.");
  addPosters(root, bank.publicBoard(d), dateKey(d), shareURL(d));
}
function newDaily(day) {
  const cards = schedule({
    bank,
    day,
    personal: drills(100).filter((c) => !c.solved),
    memory: data.memory,
    level: data.level,
    focus: data.focus,
    recent: data.history.slice(-14).flatMap((h) => h.positions),
  });
  return { day, cards, results: [], work: {}, index: 0 };
}
const dayRun = () =>
  data.daily?.day === today() ? data.daily : newDaily(today());
const black = (c) => c.fen.split(" ")[1] === "b";
const cell = (i) => "abcdefgh"[i % 8] + (8 - (i >> 3));
function preview(c) {
  const g = new Chess(c.fen),
    root = el("peek");
  root.replaceChildren();
  for (let i = 0; i < 64; i++) {
    const j = black(c) ? 63 - i : i,
      p = g.get(cell(j)),
      tile = add(
        root,
        "span",
        "",
        ((i % 8) + (i >> 3)) % 2 ? "night67" : "light67",
      );
    if (i % 8 === 0) tile.dataset.rank = cell(j)[1];
    if (i >= 56) tile.dataset.file = cell(j)[0];
    if (p)
      tile.append(
        window.academyPiece(type.indexOf(p.type) + (p.color === "b" ? 6 : 0)),
      );
  }
}
function archive(root) {
  const q = add(root, "details", "", "archive67");
  add(q, "summary", "Past community boards");
  add(
    q,
    "small",
    "Try a shared position and see how players voted. Past votes are closed.",
  );
  const dates = add(q, "div", "", "archiveList67");
  for (let i = 1; i <= 7; i++) {
    const d = today() - i;
    const a = add(
      dates,
      "a",
      i === 1
        ? "Yesterday"
        : new Date(d * 86400000).toLocaleDateString(undefined, {
            day: "numeric",
            month: "short",
            timeZone: "UTC",
          }),
    );
    a.href = shareURL(d);
  }
}
function home() {
  if (!bank) return;
  const r = dayRun(),
    done = r.results.length === 3,
    first = r.cards[0],
    n = r.results.length;
  const current = r.cards[done ? 2 : n];
  el("kicker").textContent = done
    ? "DAILY THREE · COMPLETE"
    : n
      ? "DAILY THREE · " + n + " OF 3"
      : "DAILY TRAINING";
  el("headline").textContent = done
    ? "See your results"
    : n === 2
      ? "One board left"
      : n
        ? "Keep going"
        : "Your Daily Three";
  const review = first.priorDay != null;
  el("reason").textContent = done
    ? r.results.filter((x) => x.clean).length +
      "/3 first try · New set at midnight UTC"
    : n === 2
      ? "See what other players chose."
      : n
        ? "Try the next position."
        : review
          ? "Can you still find the move from " +
            elapsed(r.day - first.priorDay) +
            " ago?"
          : first.id === "mine"
            ? "Take back a move from your game."
            : "Three positions. One shared challenge.";
  el("begin").textContent = done
    ? "Recap"
    : n || data.daily?.day === r.day
      ? "Resume"
      : "Start";
  el("goal").value = data.focus;
  el("goal").parentElement.firstChild.textContent =
    data.daily?.day === r.day ? "Next set " : "Focus ";
  preview(current);
}
for (const [id, [title]] of Object.entries(focusOptions))
  el("goal").add(new Option(title, id));
el("goal").onchange = () => {
  data.focus = el("goal").value;
  save();
  home();
};
const elapsed = (n) => (n === 1 ? "1 day" : n + " days");
function fail() {
  el("play").hidden = true;
  el("recap").hidden = false;
  el("recap").replaceChildren();
  add(el("recap"), "p", "The training positions could not load.");
  button(el("recap"), "Try again", load);
}
let loading = false;
async function load() {
  if (loading) return;
  loading = true;
  try {
    bank = pool(await puzzles());
    home();
    if (active) enter();
  } catch {
    if (active) fail();
  } finally {
    loading = false;
  }
}
function exit() {
  pauseClock();
  clearTimeout(timer);
  generation++;
  active = false;
  waiting = false;
  from = "";
  linkDay = null;
}
function enter() {
  if (!bank) {
    el("recap").hidden = false;
    el("recap").textContent = "Opening today’s positions…";
    load();
    return;
  }
  if (linkDay !== null) {
    const publicPuzzle = publicCard(bank.publicBoard(linkDay));
    if (data.daily?.day === linkDay && data.daily.results?.[2]) {
      run = {
        day: linkDay,
        cards: [publicPuzzle],
        results: [data.daily.results[2]],
        index: 0,
        work: {},
      };
    } else {
      run =
        data.shared?.day === linkDay
          ? data.shared
          : {
              day: linkDay,
              cards: [publicPuzzle],
              results: [],
              index: 0,
              work: {},
            };
      data.shared = run;
    }
  } else {
    run = dayRun();
    data.daily = run;
    if (run.results.length === 3) run.index = 3;
  }
  save();
  show();
}
function show() {
  requestAnimationFrame(() => {
    if (active)
      (globalThis.academyViews ?? document).getElementById("dailyThree").scrollIntoView({ block: "start" });
  });
  clearTimeout(timer);
  generation++;
  waiting = false;
  from = "";
  el("recap").hidden = true;
  el("recap").replaceChildren();
  el("play").hidden = false;
  el("detail").replaceChildren();
  el("poll").replaceChildren();
  el("poll").hidden = true;
  actions.replaceChildren();
  el("choices").replaceChildren();
  index = run.index;
  el("trail").hidden = linkDay !== null;
  [...el("trail").children].forEach(
    (node, i) =>
      (node.className =
        i < run.results.length ? "done" : i === index ? "now" : ""),
  );
  el("title").textContent =
    linkDay !== null
      ? "Academy pick"
      : index === 0
        ? "Look again"
        : index === 1
          ? "New position"
          : index === 2
            ? "Academy pick"
            : "Your Daily Three";
  el("step").textContent =
    linkDay !== null ? dateKey(run.day) : Math.min(3, index + 1) + " / 3";
  if (index === 3) {
    recap();
    return;
  }
  card = run.cards[index];
  attempt = run.work;
  game = new Chess(card.fen);
  const result = run.results[index];
  if (result) for (const move of result.moves) game.move(move);
  else for (const move of attempt.moves || []) game.move(move);
  el("source").textContent =
    linkDay !== null || index === 2
      ? "Same board for everyone"
      : card.id === "mine"
        ? "From your review"
        : card.priorDay != null
          ? "From " + elapsed(run.day - card.priorDay) + " ago"
          : "Training";
  draw();
  if (result) {
    finished(result);
    return;
  }
  resumeClock();
  el("prompt").textContent =
    card.id === "mine"
      ? "Rewrite the game"
      : card.priorDay != null
        ? "Can you still find it?"
        : "What would you play?";
  note(
    game.history().length
      ? "Find the follow-up."
      : card.id === "mine"
        ? "Choose a stronger move than the one you played."
        : index === 2 || linkDay !== null
          ? "Make your move, then finish the line. Compare first moves after solving."
          : "Find the best continuation for " +
            (black(card) ? "Black." : "White."),
  );
}
function draw() {
  board.replaceChildren();
  el("choices").replaceChildren();
  const moves = from ? game.moves({ square: from, verbose: true }) : [];
  const last = game.history({ verbose: true }).at(-1);
  window.ground233?.(board,game,black(card),last,{locked:!!waiting||!!run.results[index]});
  el("side").textContent = game.isCheckmate()
    ? "Checkmate"
    : (game.turn() === "w" ? "White" : "Black") + " to move";
  for (let i = 0; i < 64; i++) {
    const j = black(card) ? 63 - i : i,
      s = cell(j),
      p = game.get(s);
    const b = button(
      board,
      p ? (p.color === "w" ? "♔♕♖♗♘♙" : "♚♛♜♝♞♟")[type.indexOf(p.type)] : "",
      () => tap(s, moves),
    );
    b.dataset.square = s;
    b.className =
      "sq " +
      (((i % 8) + (i >> 3)) % 2 ? "dark" : "light") +
      (p?.color === "w" ? " white" : " black");
    b.setAttribute(
      "aria-label",
      s +
        (p
          ? " " +
            (p.color === "w" ? "white " : "black ") +
            names[type.indexOf(p.type)]
          : " empty"),
    );
    b.classList.toggle(
      "legal",
      moves.some((m) => m.to === s),
    );
    b.classList.toggle("selected", from === s);
    b.classList.toggle("last", last?.from === s || last?.to === s);
    if (i >= 56 || i % 8 === 0) add(b, "span", s, "coord");
  }
}
function tap(s, moves) {
  if (waiting || run.results[index] || !active) return;
  if (game.get(s)?.color === game.turn()) {
    from = from === s ? "" : s;
    draw();
    return;
  }
  const choices = moves.filter((m) => m.to === s);
  if (!choices.length) {
    note(from ? "Choose a marked destination." : "Tap a piece first.");
    return;
  }
  if (choices.length === 1) {
    play(choices[0]);
    return;
  }
  el("choices").replaceChildren();
  for (const m of choices) {
    const b = button(el("choices"), "", () => play(m));
    b.setAttribute(
      "aria-label",
      "Promote to " + names[type.indexOf(m.promotion)],
    );
    b.append(
      window.academyPiece(
        type.indexOf(m.promotion) + (game.turn() === "b" ? 6 : 0),
      ),
    );
  }
}
function play(m) {
  if (waiting || run.results[index]) return;
  pauseClock();
  const ply = game.history().length;
  if (!ply && !attempt.first && !attempt.help) attempt.first = m.lan;
  from = "";
  if (m.lan !== card.line[ply] && !m.san.endsWith("#")) {
    attempt.misses = (attempt.misses || 0) + 1;
    save();
    draw();
    note(m.san + " is legal. Try a different continuation.");
    return;
  }
  game.move(m.lan);
  window.academySound?.move(m);
  if (game.isCheckmate() || game.history().length === card.line.length) {
    solve();
    return;
  }
  const reply = card.line[ply + 1];
  attempt.moves = card.line.slice(0, ply + 2);
  save();
  waiting = true;
  draw();
  note("Opponent’s reply…");
  for (const b of actions.querySelectorAll("button")) b.disabled = true;
  timer = setTimeout(() => {
    if (!active) return;
    const response=game.move(reply);
    window.academySound?.move(response);
    waiting = false;
    draw();
    note("Your turn. Finish the line.");
    for (const b of actions.querySelectorAll("button")) b.disabled = false;
  }, 390);
}
function solve() {
  window.academySound?.delayed?.("win",160);
  const result = {
    moves: game.history({ verbose: true }).map((m) => m.lan),
    first: attempt.first,
    firstMs: Math.round(attempt.ms || 0),
    clean: !attempt.help && !attempt.misses,
    reveal: !!attempt.reveal,
  };
  run.results[index] = result;
  run.work = {};
  from = "";
  if (linkDay === null) {
    if (!result.reveal) window.dispatchEvent(new Event("trioSolved125"));
    if (card.id === "mine" && result.clean) {
      const exact = drills(100).find(
        (c) => posKey(c.fen) === posKey(card.fen) && c.bestU === card.line[0],
      );
      if (exact) complete(exact);
    }
    if (
      run.results.length === 3 &&
      !data.history.some((h) => h.day === run.day)
    ) {
      data = saveRound(data, run.day, run.cards, run.results);
      if (run.results.some((x) => !x.reveal)) record("dailyThree");
    }
  }
  save();
  if (active && !window.inMatch && !result.reveal && linkDay === null && index < 2 && today() === run.day) {
    window.previousPuzzle97?.({fen:card.fen,moves:result.moves,title:"Daily Three · Position " + (index+1)}, "trio");
    run.index++;
    save();
    show();
    home();
    return;
  }
  draw();
  finished(result);
  home();
}
function explain(c, r) {
  const g = new Chess(c.fen),
    played = r.moves.map((m) => g.move(m));
  const first = played[0],
    last = played.at(-1);
  if (g.isCheckmate())
    return (
      last.san +
      " leaves the king in check with no legal escape, block or capture."
    );
  const piece = names[type.indexOf(first.piece)];
  const take = last.captured
    ? " The last move takes the " +
      names[type.indexOf(last.captured)] +
      " on " +
      last.to +
      "."
    : "";
  const attack = new Chess(first.after);
  const targets = attack
    .board()
    .flat()
    .filter(
      (p) =>
        p &&
        p.color !== first.color &&
        attack.attackers(p.square, first.color).includes(first.to),
    );
  if (c.theme === "fork" && targets.length >= 2)
    return (
      "The " +
      piece +
      " on " +
      first.to +
      " attacks " +
      targets.map((p) => p.square).join(" and ") +
      "." +
      take
    );
  if (last.promotion)
    return (
      last.san +
      " promotes the pawn to a " +
      names[type.indexOf(last.promotion)] +
      "."
    );
  if (attack.isCheck())
    return (
      first.san +
      " forces a response to check. After " +
      played[1].san +
      " you have " +
      last.san +
      "." +
      take
    );
  return patterns[c.theme][1] + take;
}
function finished(r) {
  const mine = card.id === "mine",
    shared = index === 2 || linkDay !== null;
  el("side").textContent = game.isCheckmate() ? "Checkmate" : "Line complete";
  el("prompt").textContent = r.reveal
    ? "Solution"
    : r.clean
      ? card.priorDay != null
        ? "You remembered"
        : "First try"
      : "Solved with practice";
  const moves = game.history().join("  ");
  note(moves);
  if (card.priorDay != null) {
    const past = elapsed(run.day - card.priorDay) + " ago";
    const seconds = (ms) => (ms / 1000).toFixed(1) + "s";
    let text = card.previous
      ? "First try " + past + "."
      : "Needed practice " + past + ".";
    if (r.clean && card.previous && card.previousMs && r.firstMs)
      text =
        "First move · " +
        seconds(card.previousMs) +
        " " +
        past +
        " → " +
        seconds(r.firstMs) +
        " today.";
    else if (r.clean) text += " Today you found it without help.";
    else text += " We’ll bring this position back.";
    add(el("feedback"), "span", text, "compare67");
  }
  actions.replaceChildren();
  button(
    actions,
    linkDay !== null
      ? "Play my Daily Three"
      : index === 2
        ? "See my recap"
        : "Next position",
    () => {
      if (linkDay !== null || today() !== run.day) {
        if (linkDay !== null) history.replaceState(null, "", location.pathname);
        linkDay = null;
        enter();
        return;
      }
      run.index++;
      save();
      show();
    },
    "primary",
  );
  const info = el("detail");
  if (mine) {
    add(info, "strong", card.skill);
    add(
      info,
      "p",
      "Your game · " + [card.old, card.reply].filter(Boolean).join(" "),
    );
    add(info, "p", "Stockfish · " + (card.pv || moves));
    const compare = button(info, "Replay my move", () => {
      const original = compare.textContent === "Replay my move";
      game = new Chess(card.fen);
      if (original) game.move(card.old);
      else for (const move of r.moves) game.move(move);
      draw();
      el("side").textContent = original
        ? "Your original move"
        : "Improved line";
      compare.textContent = original ? "See improvement" : "Replay my move";
    });
    const next = new Chess(card.fen);
    let branch;
    try {
      const [best, reply] = card.pv.split(" ");
      if (best && reply && next.move(best).lan === r.moves[0]) {
        next.move(reply);
        if (!next.isGameOver()) branch = next.fen();
      }
    } catch {}
    if (branch)
      add(
        info,
        "small",
        "Take over after Stockfish’s reply and see if you can hold the position.",
      );
    button(info, branch ? "Play the new line" : "Play from here", () => {
      if (
        !(globalThis.academyViews ?? document).getElementById("ahistory").textContent.trim() ||
        confirm("Replace your current practice position?")
      )
        window.practiceFen(branch || card.fen);
    });
  } else {
    add(info, "strong", card.skill);
    add(info, "p", explain(card, r));
    if (r.moves.length > 1) {
      const state = add(info, "small", "");
      let pos = r.moves.length;
      const replay = button(info, "Step through line", () => {
        pos = (pos + 1) % (r.moves.length + 1);
        game = new Chess(card.fen);
        for (const move of r.moves.slice(0, pos)) game.move(move);
        draw();
        el("side").textContent =
          pos === r.moves.length
            ? "Line complete"
            : (game.turn() === "w" ? "White" : "Black") + " to move";
        state.textContent = pos
          ? "Move " +
            pos +
            " of " +
            r.moves.length +
            " · " +
            game.history().at(-1)
          : "Starting position";
        replay.textContent =
          pos === r.moves.length ? "Replay again" : "Next move";
      });
    }
  }
  if (shared) {
    poll(r);
    buttonsForShare(info, run.day);
    if (linkDay !== null) archive(info);
  }
}
function recap() {
  el("play").hidden = true;
  const root = el("recap");
  root.hidden = false;
  const day = run.day,
    clean = run.results.filter((x) => x.clean).length;
  add(root, "small", dateKey(day) + " · UTC");
  add(root, "h2", clean + " of 3 on the first try");
  const week = add(root, "div", "", "week67");
  for (let i = day - 6; i <= day; i++) {
    const past = data.history.find((h) => h.day === i),
      tile = add(week, "div", "");
    add(
      tile,
      "small",
      new Date(i * 86400000).toLocaleDateString(undefined, {
        weekday: "narrow",
        timeZone: "UTC",
      }),
    );
    const n = add(tile, "strong", past ? String(past.clean) : "–");
    if (past) n.classList.add("played67");
  }
  add(
    root,
    "small",
    "First-try solves over the last seven days · A dash means no session.",
  );
  for (const [i, c] of run.cards.entries()) {
    const btn = button(
      root,
      "",
      () => {
        run.index = i;
        show();
      },
      "recapLine67",
    );
    add(btn, "span", c.skill);
    add(
      btn,
      "small",
      (run.results[i].clean
        ? "First try"
        : run.results[i].reveal
          ? "Revealed"
          : "Practiced") + "  ›",
    );
  }
  const summary = data.history.filter((x) => x.reviewed && x.day > day - 35);
  if (summary.length)
    add(
      root,
      "p",
      "On return visits, you found " +
        summary.filter((x) => x.retained).length +
        " of " +
        summary.length +
        " repeat positions without help in the past 35 days.",
    );
  const next = schedule({
    bank,
    day: day + 1,
    personal: drills(100).filter((c) => !c.solved),
    memory: data.memory,
    level: data.level,
    focus: data.focus,
  })[0];
  add(
    root,
    "p",
    next.priorDay != null
      ? "Due for a retry tomorrow · " + next.skill + "."
      : "Tomorrow · A new shared board and two positions for you.",
  );
  button(root,"Share score",()=>shareCard(clean+" of 3","Your Daily Three · First try · "+dateKey(day),shareURL(day),status));
  buttonsForShare(root, day);
  archive(root);
  button(root, "Review a game", () => page("gameReview"));
  button(root, "Home", () => page("home"));
}
async function poll(result, submit = false) {
  const root = el("poll"),
    turn = generation,
    d = run.day,
    position = card;
  root.hidden = false;
  root.replaceChildren();
  if(!signedIn()){
    add(root,"small","Your practice stays on this device. Sign in to vote on future puzzles.");
    return;
  }
  add(root, "small", "Checking the community vote…");
  const params = { date: dateKey(d), puzzle: position.id };
  const san = (uci) => new Chess(position.fen).move(uci).san;
  try {
    const response = await request("pick", {
      task: submit ? "vote" : "results",
      ...params,
      ...(submit ? { move: result.first } : {}),
    });
    if (turn !== generation) return;
    if (!Array.isArray(response.counts)) throw Error();
    root.replaceChildren();
    add(root, "h3", "Community vote");
    if (response.mine)
      add(root, "small", "Your recorded move · " + san(response.mine));
    else if (!response.open) add(root, "small", "This vote is closed.");
    else if (!signedIn())
      add(root, "small", "Verified accounts can contribute one move a day.");
    else if (!result.first)
      add(root, "small", "Only an unaided first move can be submitted.");
    else {
      button(root, "Add my first move · " + san(result.first), () =>
        poll(result, true),
      );
      add(
        root,
        "small",
        "Optional. Your choice is stored with your account for up to 31 days. Only totals are shown.",
      );
    }
    if (response.total) {
      add(root, "p", response.total + " votes · First moves chosen");
      for (const row of response.counts.slice(0, 5)) {
        const line = add(root, "div", "", "tally67");
        add(line, "b", san(row.move));
        const bar = add(line, "progress", "");
        bar.max = response.total;
        bar.value = row.votes;
        add(
          line,
          "small",
          Math.round((100 * row.votes) / response.total) + "%",
        );
      }
    } else add(root, "p", "Results appear after three players vote.");
    button(root, "Refresh votes", () => poll(result));
  } catch {
    if (turn !== generation) return;
    root.replaceChildren();
    add(
      root,
      "small",
      today() - d > 30
        ? "The voting window has ended."
        : "Community vote unavailable. You can keep practicing.",
    );
    if (today() - d <= 30) button(root, "Retry", () => poll(result));
  }
}
async function metrics() {
  const admin = (globalThis.academyViews ?? document).getElementById("adminPanel"),
    output = el("metric");
  if (
    !admin?.open ||
    admin.hidden ||
    !(globalThis.academyViews ?? document).getElementById("pickMetrics").open
  )
    return;
  output.textContent = "Loading…";
  try {
    const s = await request("pick", { task: "insights" });
    if (!admin.open || admin.hidden || !Number.isInteger(s.participants))
      throw Error();
    output.textContent =
      "Last 7 complete UTC days · " +
      s.participants +
      " voters, " +
      s.ballots +
      " votes. " +
      s.repeat +
      " voted on multiple days. " +
      s.returning +
      " also voted the week before. Only voluntary votes are counted.";
  } catch {
    output.textContent = admin.hidden ? "" : "Participation data unavailable.";
  }
}
onDashboard(()=>{
el("refresh").onclick = metrics;
(globalThis.academyViews ?? document).getElementById("pickMetrics").ontoggle = metrics;
});
el("exit").onclick = () => page("home");
window.addEventListener("visit", ({ detail }) => {
  if (active && linkDay !== null && location.search.startsWith("?pick="))
    history.replaceState(null, "", location.pathname);
  exit();
  if (detail === "dailyThree") {
    active = true;
    linkDay = pendingLink;
    pendingLink = null;
    enter();
  }
  if (detail === "home") home();
});
window.addEventListener("progressLive286",({detail:{changed}})=>{
  if(!changed.includes("daily246"))return;
  const fresh=read(),next=linkDay===null?fresh.daily:fresh.shared;
  if(active&&run&&next&&Array.isArray(next.cards)&&Array.isArray(next.results)&&
     Number.isInteger(next.index)&&next.index>=0&&next.index<=next.cards.length&&
     next.day===run.day&&JSON.stringify(run)!==JSON.stringify(next)){
    thinking=null;
    data=fresh;run=next;show();
  }else{
    data=fresh;
    if(active&&run){if(linkDay===null)data.daily=run;else data.shared=run}
    if(!active)home();
  }
});
window.addEventListener("reviewCardsChanged", home);
setInterval(() => {
  if (!document.hidden && dayMarker !== today()) {
    dayMarker = today();
    home();
  }
}, 30000);
let dayMarker = today();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) home();
});
window.addEventListener("storage", (e) => {
  if (e.key === key && !active) {
    data = read();
    home();
  }
});
const params = new URLSearchParams(location.search),
  date = params.get("pick") === "today" ? dateKey(today()) : params.get("pick");
if (
  !location.hash &&
  params.size === 1 &&
  /^\d{4}-\d\d-\d\d$/.test(date || "")
) {
  const d = Date.parse(date + "T00:00:00Z") / 86400000;
  if (Number.isInteger(d) && d >= 0 && d <= today() && dateKey(d) === date) {
    pendingLink = d;
    page("dailyThree");
  }
}
load();
