import { request } from "./online.js?v=125";
import { Chess } from "./assets/chess.mjs";
import { books } from "./books.js?v=65";
const el = (id) => (globalThis.academyViews ?? document).getElementById(id);
const key = "gm-library65:" + (window.academyLocalProfile || "guest");
const glyphs = "♔♕♖♗♘♙♚♛♜♝♞♟",
  pieces = "kqrbnp";
let saved = { own: [], notes: {}, done: {}, last: {}, compact: true };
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
function refreshDone279() {
  try {
    const current=JSON.parse(localStorage.getItem(key));
    for(const [id,done] of Object.entries(current?.done||{}))
      if(done===true && id.includes(":"))saved.done[id]=true;
  }catch{}
}
function save() {
  refreshDone279();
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
// Reuse the Academy's legal opening lines. The final move is a recall checkpoint.
const openings = lessons.map(({ id, eco, name, line, desc }) => ({
  key: "opening-" + id,
  title: name,
  theme: "Opening",
  players: "Opening academy",
  event: eco,
  line: line.join(" "),
  result: "*",
  opening: true,
  chapters: [
    [
      line.length - 1,
      "Recall the next move",
      "Finish the " + name + " line.",
      desc,
      "This is the " + name + " (" + eco + "). " + desc,
    ],
  ],
}));
saved.stars ??= {};
saved.recent ??= {};
let tab = "all",
  topic = "Any",
  limit = 12,
  remote = [],
  pageOffset = 0,
  fetchId = 0,
  active = false;
const search = el("findStudy71"),
  order = el("sortStudy71"),
  compact = el("compact71"),
  composer = el("composer71");
const iconFor = {
  Opening: "♞",
  Middlegame: "♝",
  Endgame: "♜",
  Community: "♟",
  Personal: "♛",
};
const normalize = (text) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[’']/g, "")
    .replace(/[\u0300-\u036f]/g, "");
const category = (b) => b.theme || "Personal";
const star = (b) => Boolean(saved.stars[b.key]);
function makeButton(root, label, cls, act) {
  const button = add(root, "button", label);
  button.className = cls;
  button.type = "button";
  button.onclick = act;
  return button;
}
function prepareStudy(pgn = "", title = "") {
  if (pgn.length > 30000) {
    notice("Use a PGN under 30,000 characters.");
    return;
  }
  if (
    pgn &&
    (el("studyPGN").value || el("studyTitle").value) &&
    !confirm("Replace the current unsaved study draft?")
  )
    return;
  if (pgn) {
    el("studyPGN").value = pgn;
    el("studyTitle").value = title.slice(0, 80);
  }
  el("studyReader").hidden = true;
  el("studyChooser").hidden = false;
  composer.open = true;
  el("studyTitle").focus();
  composer.scrollIntoView({ block: "center" });
}
el("branch140").onclick = () => {
  const notes = moves.map((_,i)=>saved.notes[book.key+":"+i]||"");
  notes.push(saved.notes[book.key+":"+moves.length]||"");
  window.dispatchEvent(new CustomEvent("copyStudy140",{detail:{...book,moves,initial,notes}}));
};
el("fromReview71").onclick = () => {
  if (window.reviewToStudio140) return window.reviewToStudio140();
  if (window.inMatch) return;
  const g = new Chess();
  try {
    g.loadPgn(el("reviewPGN").value);
  } catch {
    return;
  }
  const head = g.getHeaders();
  const title =
    [head.White, head.Black].filter((v) => v && v !== "?").join(" vs. ") ||
    "My game review";
  g.deleteComments();
  page("study");
  prepareStudy(g.pgn(), title);
};
el("newStudy71").onclick = () => prepareStudy();
el("authors71").onclick = () => page("creator");
function resetList() {
  limit = 12;
  shelf();
}
for (const b of (globalThis.academyViews ?? document).querySelectorAll("[data-shelf]"))
  b.onclick = () => {
    tab = b.dataset.shelf;
    topic = "Any";
    resetList();
  };
search.oninput = order.onchange = resetList;
compact.onclick = () => {
  saved.compact = !saved.compact;
  save();
  shelf();
};
el("moreStudies71").onclick = () => {
  limit += 12;
  shelf();
};
function preview(b, card) {
  if (b.link) {
    add(card, "p", b.prompt);
    return;
  }
  if (!b.chapters) {
    const line = b.line.split(" ").slice(0, 8).join(" ");
    add(
      card,
      "p",
      line + (b.line.split(" ").length > 8 ? " …" : "") || "Starting position",
    );
    return;
  }
  const box = add(card, "div", "");
  box.className = "chapters71";
  for (const [i, label] of b.chapters.slice(0, 3)) {
    const btn = makeButton(
      box,
      (saved.done[b.key + ":" + i] ? "✓ " : "○ ") + label,
      "chapter71",
      () => openBook(b, i),
    );
    btn.setAttribute("aria-label", b.title + " · " + label);
  }
  if (b.chapters.length > 3) {
    const expand = makeButton(
      box,
      "+" + (b.chapters.length - 3) + " more",
      "chapter71 more71",
      () => {
        expand.remove();
        for (const [i, label] of b.chapters.slice(3))
          makeButton(
            box,
            (saved.done[b.key + ":" + i] ? "✓ " : "○ ") + label,
            "chapter71",
            () => openBook(b, i),
          );
      },
    );
  }
}
function shelf() {
  refreshDone279();
  const root = el("studyShelf"),
    topics = el("topics71");
  const all = [...books, ...remote, ...saved.own, ...openings];
  const query = normalize(search.value.trim()).split(/\s+/);
  const entries = all.filter((b) => {
    if (tab === "mine" && category(b) !== "Personal") return false;
    if (tab === "saved" && !star(b)) return false;
    if (tab === "picks" && !books.includes(b)) return false;
    const hay = normalize(
      [
        b.title,
        b.players,
        category(b),
        b.event,
        b.prompt,
        ...(b.chapters || []).map((c) => c[1]),
      ].join(" "),
    );
    return query.every((word) => hay.includes(word));
  });
  topics.hidden = tab !== "topics";
  topics.replaceChildren();
  if (!topics.hidden) {
    for (const group of ["Any", ...Object.keys(iconFor)]) {
      const n = entries.filter(
        (b) => group === "Any" || category(b) === group,
      ).length;
      const b = makeButton(topics, group + " · " + n, "topic71", () => {
        topic = group;
        resetList();
      });
      b.setAttribute("aria-pressed", String(group === topic));
    }
  }
  for (const b of (globalThis.academyViews ?? document).querySelectorAll("[data-shelf]"))
    b.setAttribute("aria-pressed", String(b.dataset.shelf === tab));
  const items = entries.filter((b) => topic === "Any" || category(b) === topic);
  if (order.value === "az")
    items.sort((a, b) => a.title.localeCompare(b.title));
  if (order.value === "recent")
    items.sort(
      (a, b) =>
        (saved.recent[b.key] || b.time || 0) -
        (saved.recent[a.key] || a.time || 0),
    );
  if (order.value === "chapters")
    items.sort((a, b) => (b.chapters?.length || 0) - (a.chapters?.length || 0));
  compact.setAttribute("aria-pressed", String(!!saved.compact));
  compact.title = saved.compact ? "Show chapter previews" : "Hide chapter previews";
  root.classList.toggle("compact71", !!saved.compact);
  root.replaceChildren();
  el("studyCount71").textContent =
    items.length + " free " + (items.length === 1 ? "study" : "studies");
  if (!items.length)
    add(
      root,
      "p",
      tab === "saved" && !search.value
        ? "Star a study to save it here."
        : tab === "mine" && !search.value
          ? "Create your first study or import a PGN."
          : "No matching studies.",
    );
  el("moreStudies71").hidden = limit >= items.length;
  for (const b of items.slice(0, limit)) {
    const row = add(root, "article", ""),
      mark = add(row, "span", iconFor[category(b)] || "♟");
    mark.className = "badge71";
    mark.setAttribute("aria-hidden", "true");
    const body = add(row, "div", "");
    const open = async () => {
      if (b.link) {
        saved.recent[b.key] = Date.now();
        save();
        try {
          const { openPublishedLesson } = await import("./hub.js?v=125");
          openPublishedLesson(b.link);
        } catch {
          notice("Could not open this community lesson. Reconnect and try again.");
        }
      } else openBook(b);
    };
    makeButton(body, b.title, "title71", open);
    const found = b.chapters?.filter(
      ([i]) => saved.done[b.key + ":" + i],
    ).length;
    const info = b.chapters
      ? [category(b), b.event, found + "/" + b.chapters.length + " solved"]
      : b.link
        ? ["Community", b.players]
        : ["Personal", "This device"];
    add(body, "small", info.join(" · "));
    if (b.players && !b.link && !b.opening) add(body, "p", b.players);
    if (!saved.compact) preview(b, body);
    const fav = makeButton(row, star(b) ? "★" : "☆", "star71", () => {
      if (star(b)) delete saved.stars[b.key];
      else saved.stars[b.key] = true;
      save();
      if (tab === "saved") shelf();
      else updateStar();
    });
    function updateStar() {
      fav.textContent = star(b) ? "★" : "☆";
      fav.setAttribute("aria-pressed", String(star(b)));
      fav.setAttribute("aria-label", "Save study · " + b.title);
    }
    updateStar();
  }
}
async function community(more = false) {
  const ticket = ++fetchId,
    msg = el("community71"),
    next = el("moreLessons71");
  if (!more) {
    remote = [];
    pageOffset = 0;
    shelf();
  }
  next.hidden = true;
  msg.textContent = "";
  if (!navigator.onLine) {
    msg.textContent = "Offline · Community lessons need a connection.";
    return;
  }
  try {
    const data = await request("events", {
      task: "library",
      offset: pageOffset,
    });
    if (ticket !== fetchId || !active) return;
    if (!Array.isArray(data.items)) throw Error();
    for (const item of data.items.slice(0, 12)) {
      if (
        item.status !== "published" ||
        !/^([a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.test(item.id) ||
        remote.some((b) => b.link === item.id)
      )
        continue;
      remote.push({
        link: item.id,
        key: "creator-" + item.id,
        theme: "Community",
        title: item.title,
        players: item.handle,
        prompt: item.prompt,
        time: Date.parse(item.submitted),
      });
    }
    next.hidden = data.items.length <= 12;
    if (!next.hidden) pageOffset += 12;
    if (data.items.length) shelf();
  } catch {
    if (ticket !== fetchId || !active) return;
    msg.textContent = "Community lessons are unavailable.";
    makeButton(msg, "Retry", "", () => community(more));
  }
}
el("moreLessons71").onclick = () => community(true);
window.addEventListener("visit", ({ detail }) => {
  active = detail === "study";
  if (active) community();
  else {
    fetchId++;
    remote = [];
  }
});
window.addEventListener("archiveLive286",({detail})=>{
 if(detail.changed.includes("library")){
   refreshDone279();
   if(active&&!editing)shelf();
 }
});
window.addEventListener("identityChanged", () => {
  remote = [];
  fetchId++;
  if (active) community();
  else shelf();
});
window.addEventListener("online", () => {
  if (active) community();
});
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
function openBook(b, start) {
  saved.recent[b.key] = Date.now();
  notice("");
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
  const position = start ?? saved.last[b.key] ?? first;
  flip = b.key === "century" || (b.opening && first % 2 === 1);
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
    if (chapter) {
      const id=book.key+":"+at;
      saved.done[id]=true;
      window.dispatchEvent(new CustomEvent('archive246',{detail:{op:'library',owner:window.academyLocalProfile,data:{done:{[id]:true}}}}));
    }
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
  delete saved.stars[book.key];
  delete saved.recent[book.key];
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
    composer.open = false;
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
