import { track } from "../src/growth/funnelTracker.js";
import { dailyCard } from "../src/growth/shareCards.js";
import { Chess } from "/assets/chess.mjs";
import { Engine } from "./engine.mjs";
import { load, rpc, url } from "./api.mjs";
const $ = (id) => document.getElementById(id);
let c,
  game,
  engine,
  round = 0,
  ready = false,
  done = false,
  selected,
  last,
  audio,
  muted = false,
  won = false,
  image;
try {
  muted = localStorage.getItem("gm.comeback.mute") === "1";
} catch {}
function sound() {
  $("sound").textContent = muted ? "Unmute" : "Mute";
}
function unlock() {
  if (!muted)
    try {
      audio ??= new AudioContext();
      void audio.resume().catch(() => {});
    } catch {}
}
$("sound").onclick = () => {
  muted = !muted;
  sound();
  unlock();
  try {
    localStorage.setItem("gm.comeback.mute", muted ? "1" : "0");
  } catch {}
};
function celebrate() {
  if (!muted && audio)
    try {
      const o = audio.createOscillator(),
        g = audio.createGain(),
        t = audio.currentTime;
      o.frequency.setValueAtTime(460, t);
      o.frequency.exponentialRampToValueAtTime(1350, t + 0.16);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + 0.56);
    } catch {}
  import("./confetti.mjs")
    .then(({ create }) => {
      const fire = create(null,{useWorker:false,resize:true});
      if (won)
        fire({
          particleCount: 108,
          spread: 95,
          colors: ["#f7c469", "#fff7de", "#5bd6a6"],
          disableForReducedMotion: true,
        });
    })
    .catch(() => {});
}
function meter(n) {
  $("percent").textContent = n + "%";
  $("bar").setAttribute("aria-valuenow", n);
  $("bar").firstElementChild.style.width = n + "%";
}
function counts() {
  $("counts").textContent =
    c.saves_count + " saves / " + c.attempts_count + " attempts";
}
function draw() {
  const legal = selected
    ? game.moves({ square: selected, verbose: true }).map((m) => m.to)
    : [];
  const black = c.player_color === "b";
  const names = {
    k: "king",
    r: "rook",
    b: "bishop",
    n: "knight",
    q: "queen",
    p: "pawn",
  };
  for (let i = 0; i < 64; i++) {
    const j = black ? 63 - i : i,
      s = "abcdefgh"[j % 8] + (8 - (j >> 3)),
      p = game.get(s);
    let b = $("board").children[i];
    if (!b) {
      b = document.createElement("button");
      b.dataset.square = s;
      b.onclick = () => tap(s);
      $("board").append(b);
    }
    const token = p ? p.color + p.type : "";
    if (b.dataset.piece !== token) {
      b.dataset.piece = token;
      b.replaceChildren();
      if (p)
        b.append(
          window.academyPiece(
            "kqrbnp".indexOf(p.type) + (p.color === "b" ? 6 : 0),
          ),
        );
    }
    b.disabled = !ready;
    b.setAttribute(
      "aria-label",
      s +
        (p
          ? " " + (p.color === "w" ? "White " : "Black ") + names[p.type]
          : ""),
    );
    b.setAttribute("aria-pressed", String(s === selected));
    b.className = [
      (j + (j >> 3)) % 2 ? "dark" : "",
      s === selected ? "selected" : "",
      legal.includes(s) ? (p ? "legal capture" : "legal") : "",
      last && (s === last.from || s === last.to) ? "last" : "",
    ].join(" ");
  }
  $("board").dataset.fen = game.fen();
  $("resign").disabled = !ready;
}
function tap(s) {
  if (!ready || done) return;
  unlock();
  if (
    !selected ||
    !game.moves({ square: selected, verbose: true }).some((m) => m.to === s)
  ) {
    selected =
      selected !== s && game.get(s)?.color === c.player_color ? s : null;
    draw();
    return;
  }
  ready = false;
  last = game.move({ from: selected, to: s, promotion: $("promotion").value });
  selected = null;
  void step(round);
}
const resultCard = document.createElement("button");
resultCard.id = "copy-result-card";
resultCard.textContent = "Copy Result Card";
resultCard.hidden = true;
$("friend").before(resultCard);
for (const el of [resultCard,$("friend"),$("link"),$("card")]) {
  el.addEventListener("click",()=>track("share_clicked"));
}
resultCard.onclick = () => {
  const card = dailyCard(c,game.history({verbose:true}));
  if (card) void clipboard(card);
  else $("message").textContent = "A new daily position is available.";
};
function finish(resigned = false) {
  if (done) return;
  done = true;
  ready = false;
  engine.close();
  draw();
  const drawResult = !resigned && game.isDraw();
  won = drawResult || (!resigned && game.turn() !== c.player_color);
  meter(won ? 100 : 0);
  $("result").textContent = drawResult
    ? "You held the draw!"
    : won
      ? "Comeback complete!"
      : resigned
        ? "You resigned"
        : "Stockfish wins";
  $("status").textContent = drawResult
    ? "Draw"
    : resigned
      ? "Game over"
      : "Checkmate";
  $("tools").hidden = true;
  $("end").hidden = false;
  $("friend").hidden = !won;
  $("again").disabled = true;
  if (won) celebrate();
  $("record").textContent = "Saving result…";
  rpc("record_comeback_attempt", { challenge_id: c.id, succeeded: won })
    .then(() => {
      c.attempts_count++;
      if (won) {
        track("comeback_won");
        c.saves_count++;
        resultCard.hidden = !dailyCard(c,game.history({verbose:true}));
      }
      counts();
      $("record").textContent = won
        ? "Saved from " + c.survival_probability + "% starting odds."
        : "Try another line.";
    })
    .catch(() => {
      $("record").textContent = "Result could not be confirmed.";
    })
    .finally(() => {
      $("again").disabled = false;
    });
}
function failed() {
  ready = false;
  engine?.close();
  $("status").textContent = "Couldn’t load this challenge.";
  $("retry").hidden = false;
  if (game) {
    $("status").textContent = "Engine stopped. Restart this round.";
    draw();
  }
}
async function step(n) {
  try {
    while (n === round) {
      if (game.isGameOver()) {
        finish();
        return;
      }
      draw();
      const human = game.turn() === c.player_color;
      $("status").textContent = human
        ? "Evaluating…"
        : "Stockfish 19 is thinking…";
      const moves = game.history({ verbose: true }).map((m) => m.lan);
      const reading = await engine.search(c.fen, moves);
      if (n !== round) return;
      if (moves.length)
        meter(human ? reading.survival : reading.opponentSurvival);
      if (human) {
        ready = true;
        draw();
        $("status").textContent =
          "Your move" + (game.inCheck() ? " · Check" : "");
        return;
      }
      last = game.move(reading.move);
    }
  } catch {
    if (n === round) failed();
  }
}
async function start() {
  const n = ++round;
  engine?.close();
  won = done = ready = false;
  resultCard.hidden = true;
  selected = last = null;
  $("retry").hidden = $("end").hidden = true;
  $("message").textContent = "";
  try {
    c ??= await load();
    if (n !== round) return;
    game = new Chess(c.fen);
    if (game.isGameOver()) throw Error();
    $("kicker").textContent =
      (c.is_daily
        ? "DAILY COMEBACK  /  " + c.daily_date
        : "COMEBACK CHALLENGE") +
      "  ·  " +
      (c.player_color === "b" ? "BLACK" : "WHITE");
    $("title").textContent = c.title;
    $("goal").textContent =
      "Draw or beat Stockfish 19." +
      (c.player_color !== game.turn() ? " Stockfish moves first." : "");
    $("initial").textContent = "Started at " + c.survival_probability + "%";
    for (const id of ["meter", "board", "share", "sound", "tools"])
      $(id).hidden = false;
    sound();
    counts();
    meter(c.survival_probability);
    draw();
    $("status").textContent = "Loading Stockfish 19…";
    engine = new Engine();
    await engine.start();
    await step(n);
  } catch {
    if (n === round) failed();
  }
}
$("again").onclick = $("retry").onclick = start;
$("resign").onclick = () => {
  if (ready) finish(true);
};
const copy = () =>
  won
    ? "Stockfish gave me a " +
      c.survival_probability +
      "% chance to survive this lost position on GM Academy—and I saved it. Can you? " +
      url(c)
    : "Can you save this position against Stockfish 19? " + url(c);
async function clipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    $("message").textContent = "Copied!";
  } catch {
    $("message").textContent = text;
  }
}
$("friend").onclick = async () => {
  if (navigator.share)
    try {
      await navigator.share({ text: copy() });
      return;
    } catch (e) {
      if (e.name === "AbortError") return;
    }
  await clipboard(copy());
};
$("link").onclick = () => clipboard(url(c));
$("card").onclick = async () => {
  try {
    if (!image) {
      $("card").textContent = "Creating image…";
      image = await (await import("./card.mjs")).card(c);
      $("card").textContent = "Share image";
    }
    if (navigator.canShare?.({ files: [image] })) {
      try {
        await navigator.share({ files: [image], text: copy() });
        return;
      } catch (e) {
        if (e.name === "AbortError") return;
      }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(image);
    a.download = image.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  } catch {
    $("card").textContent = "Share image";
    $("message").textContent = "Image unavailable. Try copying the link.";
  }
};
window.addEventListener("pagehide", () => {
  round++;
  engine?.close();
  ready = false;
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted && !done) {
    if (game) {
      engine = new Engine();
      const n = ++round;
      engine
        .start()
        .then(() => step(n))
        .catch(failed);
    } else start();
  }
});
start();
