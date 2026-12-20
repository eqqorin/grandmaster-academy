import { Chess } from "./assets/chess.mjs";
import { books } from "./books.js?v=65";
const el = (id) => document.getElementById(id);
const key = "gm-library65:" + (window.academyLocalProfile || "guest");
const glyphs = "♔♕♖♗♘♙♚♛♜♝♞♟",
  pieces = "kqrbnp";
let saved = { own: [], notes: {}, done: {}, last: {} };
let book,
  moves,
  initial,
  game,
  at,
  from = "",
  chapter,
  flip,
  feedback = "",
  editing = false;
try {
  const stored = JSON.parse(localStorage.getItem(key));
  if (stored?.own && stored.notes && stored.done && stored.last) saved = stored;
} catch {}
const notice = (text) => (el("studyNotice").textContent = text);
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(saved));
    return true;
  } catch {
    notice("Could not save locally. Export your PGN before leaving.");
    return false;
  }
}
function add(parent, tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}
function shelf() {
  const root = el("studyShelf");
  root.replaceChildren();
  for (const b of [...books, ...saved.own]) {
    const card = add(root, "button", "");
    card.type = "button";
    add(card, "small", b.theme || "My study");
    add(card, "strong", b.title);
    add(card, "span", b.players || "Saved on this device");
    if (b.chapters) {
      const count = b.chapters.filter(
        ([ply]) => saved.done[b.key + ":" + ply],
      ).length;
      add(
        card,
        "small",
        b.event + " · " + count + "/" + b.chapters.length + " moves found",
      );
    }
    card.onclick = () => openBook(b);
  }
}
function jump(ply, prompt = false) {
  at = ply;
  from = "";
  feedback = "";
  game = new Chess(initial);
  for (let i = 0; i < at; i++) game.move(moves[i]);
  chapter = prompt ? book.chapters?.find((c) => c[0] === at) : null;
  saved.last[book.key] = at;
  save();
  render();
}
function openBook(b) {
  book = b;
  initial = b.initial;
  editing = !b.chapters;
  try {
    const g = new Chess(initial);
    moves = (b.line ? b.line.split(" ") : []).map((m) => g.move(m).san);
  } catch {
    notice("This study could not be opened. Check the move list.");
    return;
  }
  el("studyChooser").hidden = true;
  el("studyReader").hidden = false;
  el("readerTitle").textContent = b.title;
  el("readerEvent").textContent = b.players
    ? b.players + " · " + b.event
    : "Personal study · Saved on this device";
  el("removeStudy").hidden = !editing;
  const chapters = el("readerChapter");
  chapters.replaceChildren();
  chapters.hidden = editing;
  for (const [ply, label] of b.chapters || [])
    chapters.add(new Option(label, String(ply)));
  chapters.add(new Option("Full game", "-1"));
  const first = b.chapters?.[0][0] ?? 0;
  const position = saved.last[b.key] ?? first;
  flip = b.key === "century";
  jump(Math.min(position, moves.length), true);
  el("readerTitle").scrollIntoView({ block: "start" });
}
function render() {
  const noteKey = book.key + ":" + at;
  el("studyNote").value = saved.notes[noteKey] || "";
  el("studyNoteState").textContent = "";
  el("readerChapter").value = chapter ? String(at) : "-1";
  const previous = book.chapters?.find((c) => c[0] === at - 1);
  const turn = game.turn() === "w" ? "White" : "Black";
  el("readerText").textContent = chapter
    ? chapter[2]
    : previous
      ? previous[4]
      : editing
        ? "Play a move at the end of the line to extend your study."
        : at === moves.length
          ? "Final position · " + book.result
          : "Step through the game or choose a chapter to predict the next move.";
  el("readerSide").textContent =
    (game.isGameOver() ? "Game over" : turn + " to move") +
    " · " +
    at +
    " / " +
    moves.length;
  el("readerHint").hidden = !chapter;
  el("readerNext").textContent = chapter ? "Show move" : "Next";
  el("readerNext").disabled = at === moves.length;
  el("readerStart").disabled = el("readerBack").disabled = at === 0;
  const following = book.chapters?.find((c) => c[0] > at);
  el("nextChapter").hidden = !following;
  el("nextChapter").onclick = () => {
    if (following) jump(following[0], true);
  };
  el("readerMoves").parentElement.hidden = !!chapter;
  el("readerPractice").disabled = game.isGameOver();
  const line = el("readerMoves"),
    blackStart = new Chess(initial).turn() === "b";
  line.replaceChildren();
  moves.forEach((m, i) => {
    const ply = i + (blackStart ? 1 : 0);
    const n = Number((initial || "").split(" ")[5] || 1) + Math.floor(ply / 2);
    const btn = add(
      line,
      "button",
      (ply % 2 ? (i === 0 ? n + "… " : "") : n + ". ") + m,
    );
    if (at === i + 1) btn.setAttribute("aria-current", "step");
    btn.onclick = () => jump(i + 1);
  });
  draw();
}
function draw() {
  el("readerStatus").textContent = feedback;
  const root = el("readerBoard");
  root.replaceChildren();
  el("readerPromotion").replaceChildren();
  const targets = from ? game.moves({ square: from, verbose: true }) : [],
    last = game.history({ verbose: true }).at(-1);
  for (let i = 0; i < 64; i++) {
    const j = flip ? 63 - i : i,
      s = "abcdefgh"[j % 8] + (8 - (j >> 3)),
      p = game.get(s);
    const b = add(
      root,
      "button",
      p ? glyphs[pieces.indexOf(p.type) + (p.color === "b" ? 6 : 0)] : "",
    );
    b.className =
      "sq " +
      (((j % 8) + (j >> 3)) % 2 ? "dark" : "light") +
      (p?.color === "w" ? " white" : " black");
    b.dataset.square = s;
    b.setAttribute(
      "aria-label",
      s +
        (p
          ? " " +
            (p.color === "w" ? "white " : "black ") +
            ["king", "queen", "rook", "bishop", "knight", "pawn"][
              pieces.indexOf(p.type)
            ]
          : ""),
    );
    b.classList.toggle("selected", from === s);
    b.classList.toggle(
      "legal",
      targets.some((m) => m.to === s),
    );
    b.classList.toggle("last", last?.to === s || last?.from === s);
    add(b, "span", s).className = "coord";
    b.onclick = () => {
      if (game.get(s)?.color === game.turn()) {
        from = from === s ? "" : s;
        draw();
        return;
      }
      if (!from) return;
      const choices = targets.filter((m) => m.to === s);
      if (choices.length === 1) play(choices[0]);
      else if (choices.length) {
        const panel = el("readerPromotion");
        panel.replaceChildren();
        for (const m of choices)
          add(panel, "button", m.san).onclick = () => play(m);
      }
    };
  }
}
function play(m) {
  if (editing && at === moves.length && !game.isGameOver()) {
    if (at >= 300) {
      feedback = "Study limit reached (300 half-moves).";
      draw();
      return;
    }
    moves.push(m.san);
    book.line = moves.join(" ");
    jump(at + 1);
    return;
  }
  if (m.san === moves[at]) {
    if (chapter) window.dispatchEvent(new Event("studySolved66"));
    if (chapter) saved.done[book.key + ":" + at] = true;
    jump(at + 1);
    feedback = "Correct · " + m.san;
    draw();
  } else {
    from = "";
    feedback = editing
      ? "This move differs from the saved line. Go to its end to add moves."
      : m.san + " is legal. Try to find the move played in the game.";
    draw();
  }
}
el("readerChapter").onchange = (e) => {
  const n = Number(e.target.value);
  jump(Math.max(n, 0), n >= 0);
};
el("readerStart").onclick = () => jump(0);
el("readerNext").onclick = () => jump(at + 1);
el("readerBack").onclick = () => jump(at - 1, true);
el("readerFlip").onclick = () => {
  flip = !flip;
  draw();
};
el("readerHint").onclick = () => {
  if (chapter) {
    feedback = chapter[3];
    draw();
  }
};
el("readerPractice").onclick = () => {
  if (
    el("ahistory").textContent.trim() &&
    !confirm("Replace the practice arena position?")
  )
    return;
  window.practiceFen(game.fen());
};
el("studyNote").oninput = (e) => {
  saved.notes[book.key + ":" + at] = e.target.value;
  el("studyNoteState").textContent = save()
    ? "Saved on this device"
    : "Not saved";
};
el("readerLibrary").onclick = () => {
  el("studyReader").hidden = true;
  el("studyChooser").hidden = false;
  shelf();
  el("studyChooser").scrollIntoView({ block: "start" });
};
el("removeStudy").onclick = () => {
  if (
    !editing ||
    !confirm("Delete this personal study and its notes from this device?")
  )
    return;
  saved.own = saved.own.filter((b) => b.key !== book.key);
  delete saved.last[book.key];
  for (const k of Object.keys(saved.notes))
    if (k.startsWith(book.key + ":")) delete saved.notes[k];
  save();
  el("readerLibrary").click();
};
el("createStudy").onsubmit = (e) => {
  e.preventDefault();
  try {
    const raw = el("studyPGN").value.trim(),
      g = new Chess();
    if (raw) g.loadPgn(raw);
    const history = g.history({ verbose: true });
    if (history.length > 300)
      return notice("Use a PGN with at most 300 half-moves.");
    const b = {
      key: crypto.randomUUID(),
      title: el("studyTitle").value.trim() || "My study",
      initial: history[0]?.before || g.fen(),
      line: history.map((m) => m.san).join(" "),
    };
    saved.own.push(b);
    saved.last[b.key] = history.length;
    if (!save()) {
      saved.own.pop();
      delete saved.last[b.key];
      return;
    }
    e.target.reset();
    notice("");
    openBook(b);
  } catch {
    notice("Could not load this game. Paste a single legal PGN main line.");
  }
};
el("downloadStudy").onclick = () => {
  const g = new Chess(initial);
  g.header(
    "Event",
    book.title.replace(/[\r\n"\\]/g, " "),
    "Result",
    book.result || "*",
  );
  for (let i = 0; i <= moves.length; i++) {
    const note = [
      book.chapters?.find((c) => c[0] === i - 1)?.[4],
      saved.notes[book.key + ":" + i],
    ]
      .filter(Boolean)
      .join(" ");
    if (note) g.setComment(note.replace(/[{}]/g, ""));
    if (i < moves.length) g.move(moves[i]);
  }
  const a = document.createElement("a");
  a.download = "academy-study.pgn";
  a.href = URL.createObjectURL(
    new Blob([g.pgn()], { type: "application/x-chess-pgn" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
};
shelf();
