import { Chess } from "../assets/chess.mjs";
import { bank } from "./bank.js?v=65";
const el = (id) => document.getElementById(id);
const day = () => Math.floor(Date.now() / 86400000);
const index = () => day() % bank.length;
const key = "gma-daily-mate-v1";
const requested = new URLSearchParams(location.search).get("id");
const match = bank.findIndex(([id]) => id === requested);
const current = match < 0 ? index() : match;
const [id, fen] = bank[current];
const url = new URL("./", location.href);
url.searchParams.set("id", id);
const side = fen.split(" ")[1];
const color = side === "w" ? "White" : "Black";
const names = {
  k: "king",
  q: "queen",
  b: "bishop",
  n: "knight",
  r: "rook",
  p: "pawn",
};
const game = new Chess(fen);
const mate = game.moves({ verbose: true }).find((m) => m.san.endsWith("#"));
let from = "",
  last = null,
  assisted = false,
  wrong = 0,
  done = false;
const daily = current === index();
el("invalid").hidden = requested === null || match >= 0;
el("edition").textContent = daily ? "Puzzle of the day" : "Puzzle · " + id;
el("today").hidden = daily;
el("side").hidden = false;
el("side").textContent = color + " to move";
el("side").classList.toggle("black", side === "b");
el("next").href = "./?id=" + bank[(current + bank.length - 1) % bank.length][0];
function streak(solved = false) {
  try {
    const data = JSON.parse(localStorage.getItem(key) || "{}"),
      today = day();
    const old = Number.isInteger(data.count) && data.count > 0 ? data.count : 0;
    let n = data.last === today || data.last === today - 1 ? old : 0;
    if (solved && index() === current && data.last !== today) {
      n++;
      localStorage.setItem(key, JSON.stringify({ last: today, count: n }));
    }
    el("streak").textContent = n
      ? n + "-day puzzle streak on this device"
      : "Solve today’s puzzle to start a streak";
  } catch {
    el("streak").textContent = "Practice only · Storage unavailable";
  }
}
function feedback(text, state = "") {
  el("feedback").textContent = text;
  el("feedback").dataset.state = state;
}
function draw() {
  const board = el("board"),
    targets = from ? game.moves({ square: from, verbose: true }) : [];
  board.replaceChildren();
  for (let i = 0; i < 64; i++) {
    const j = side === "w" ? i : 63 - i,
      s = "abcdefgh"[j % 8] + (8 - (j >> 3)),
      p = game.get(s);
    const tile = document.createElement("button");
    tile.dataset.square = s;
    tile.classList.toggle("dark", !!(((j % 8) + (j >> 3)) % 2));
    tile.classList.toggle("chosen", s === from);
    tile.classList.toggle(
      "target",
      targets.some((m) => m.to === s),
    );
    tile.classList.toggle("last", last?.from === s || last?.to === s);
    tile.setAttribute(
      "aria-label",
      s +
        (p
          ? " " + (p.color === "w" ? "white" : "black") + " " + names[p.type]
          : ""),
    );
    if (p)
      tile.append(
        window.academyPiece(
          "kqrbnp".indexOf(p.type) + (p.color === "b" ? 6 : 0),
        ),
      );
    for (const [cls, text] of [
      ["rank", i % 8 === 0 ? s[1] : ""],
      ["file", i >= 56 ? s[0] : ""],
    ]) {
      if (text) {
        const label = document.createElement("span");
        label.className = cls;
        label.textContent = text;
        tile.append(label);
      }
    }
    tile.onclick = () => select(s);
    board.append(tile);
  }
  el("finish").hidden = !done;
  el("help").hidden = done;
}
function play(move, reveal = false) {
  if (done) return;
  el("promotion").hidden = true;
  from = "";
  last = game.move(move.lan);
  if (!game.isCheckmate()) {
    const san = last.san;
    game.undo();
    last = null;
    wrong++;
    feedback(san + " isn’t mate. Try another move.", "miss");
  } else {
    done = true;
    feedback(
      (reveal ? "Solution" : "Checkmate!") +
        " · " +
        last.san +
        (reveal
          ? ""
          : assisted
            ? " · Practice"
            : wrong
              ? " · " + (wrong + 1) + " attempts"
              : " · First try"),
      "win",
    );
    if (!reveal && !assisted) streak(true);
    else if (daily)
      el("reset").textContent = "Assisted practice · No streak credit";
  }
  draw();
}
function select(s) {
  if (done) return;
  el("promotion").hidden = true;
  if (game.get(s)?.color === side) {
    from = s === from ? "" : s;
    draw();
    return;
  }
  if (!from) {
    feedback("Select a " + color.toLowerCase() + " piece first.");
    return;
  }
  const choices = game
    .moves({ square: from, verbose: true })
    .filter((m) => m.to === s);
  if (!choices.length) {
    feedback("Choose a marked square.");
    return;
  }
  if (choices.length === 1) return play(choices[0]);
  const row = el("promotion").querySelector(".row");
  row.replaceChildren();
  for (const m of choices) {
    const b = document.createElement("button");
    b.textContent = names[m.promotion];
    b.onclick = () => play(m);
    row.append(b);
  }
  el("promotion").hidden = false;
}
el("hint").onclick = () => {
  assisted = true;
  from = mate.from;
  el("promotion").hidden = true;
  feedback(
    "Look for a check with the " +
      names[game.get(from).type] +
      " on " +
      from +
      ".",
  );
  draw();
};
el("answer").onclick = () => {
  assisted = true;
  play(mate, true);
};
el("retry").onclick = () => {
  game.load(fen);
  last = null;
  done = false;
  from = "";
  wrong = 0;
  assisted = true;
  feedback("Find checkmate again.");
  draw();
};
el("share").onclick = async () => {
  const text =
    done && !assisted
      ? "I solved this mate in one. Can you?"
      : "Can you find checkmate in one move?";
  if (navigator.share) {
    try {
      await navigator.share({
        title: "Grandmaster Academy",
        text,
        url: url.href,
      });
      return;
    } catch (e) {
      if (e.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url.href);
    el("message").textContent = "Puzzle link copied.";
  } catch {
    el("manual").hidden = false;
    el("link").value = url.href;
    el("link").select();
  }
};
streak();
draw();
