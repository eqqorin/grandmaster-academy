import { Chess, DEFAULT_POSITION } from "./assets/chess.mjs";
const el = (id) => (globalThis.academyViews ?? document).getElementById(id);
let lines = [],
  editing = -1;
try {
  lines = JSON.parse(localStorage.getItem("gm-lines") || "[]");
} catch {}
function save(next) {
  try {
    localStorage.setItem("gm-lines", JSON.stringify(next));
    lines = next;
    edit(-1);
    show();
  } catch {
    el("bookMsg").textContent =
      "Storage unavailable. Export a backup before editing.";
  }
}
function edit(i) {
  editing = i;
  let x = lines[i];
  el("lineName").value = x?.name || "";
  el("notation").value = x?.pgn || "";
  el("lineSide").value = x?.side || "w";
  el("bookMsg").textContent = x ? "Editing " + x.name : "";
}
el("clearLine").onclick = () => edit(-1);
el("fromArena").onclick = () => {
  el("pgnout").click();
  el("notation").value = el("pgnbox").value;
};
el("importFile").onchange = async (e) => {
  let file = e.target.files[0];
  if (file && file.size < 50000) el("notation").value = await file.text();
  else el("bookMsg").textContent = "Select a PGN under 50 KB.";
};
export function normalize(raw, side) {
  let g = new Chess();
  if (
    raw.length > 50000 ||
    /\(|\)/.test(raw) ||
    /\[Event /i.test(raw.replace(/\[Event /i, ""))
  )
    throw Error("Use a single main line under 50 KB.");
  g.loadPgn(raw);
  const moves = g.history();
  if (
    (g.getHeaders().FEN && g.getHeaders().FEN !== DEFAULT_POSITION) ||
    moves.length < (side === "b" ? 2 : 1) ||
    moves.length > 100
  )
    throw Error(
      "Start from the initial position and include a move for your side. Limit 100 plies.",
    );
  return moves.map((m, i) => (i % 2 ? "" : 1 + i / 2 + ". ") + m).join(" ");
}
el("saveLine").onclick = () => {
  try {
    const name = el("lineName").value.trim(),
      side = el("lineSide").value,
      pgn = normalize(el("notation").value, side);
    if (
      !name ||
      lines.some(
        (x, i) =>
          i !== editing &&
          x.side === side &&
          (x.name === name || x.pgn === pgn),
      )
    )
      throw Error("Use a unique variation and name for this side.");
    let next = lines.slice();
    next[editing < 0 ? lines.length : editing] = {
      name,
      side,
      pgn,
      eco: side === "w" ? "White" : "Black",
    };
    save(next);
  } catch (e) {
    el("bookMsg").textContent = e.message;
  }
};
function show() {
  const box = el("entries");
  box.replaceChildren();
  const coverage = new Set(),
    records = JSON.parse(localStorage.getItem("gm-catalog-progress") || "{}");
  lines.forEach((x, i) => {
    const g = new Chess();
    g.loadPgn(x.pgn);
    const m = g.history();
    if (x.side === "b") coverage.add(m[0]);
    else if (m.length >= 3) coverage.add(m[0] + " " + m[1]);
    const rec = records[x.eco + "|" + x.name + "|" + x.pgn];
    const entry = document.createElement("div");
    entry.className = "panel";
    const h = document.createElement("h3");
    h.textContent = x.eco + " · " + x.name;
    const p = document.createElement("p");
    p.textContent =
      x.pgn +
      " · " +
      (!rec
        ? "New"
        : rec.due <= Date.now()
          ? "Due now"
          : "Due " + new Date(rec.due).toLocaleDateString());
    entry.append(h, p);
    function action(label, fn) {
      let b = document.createElement("button");
      b.textContent = label;
      b.onclick = fn;
      entry.append(b);
    }
    action("Recall", () => {
      el("ctmode").value = "exam";
      window.catalogTrain(x, lines);
    });
    action("Learn", () => {
      el("ctmode").value = "learn";
      window.catalogTrain(x, lines);
    });
    action("Edit", () => {
      edit(i);
      el("lineName").focus();
    });
    action("Export PGN", () => {
      let a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([x.pgn + " *\n"], { type: "application/x-chess-pgn" }),
      );
      a.download = "variation.pgn";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    action("Delete", () => {
      if (confirm("Remove this variation?"))
        save(lines.filter((_, j) => j !== i));
    });
    box.append(entry);
  });
  const missing = (list) =>
    list.filter((m) => !coverage.has(m)).join(", ") || "covered";
  el("gaps").textContent =
    "Common replies to prepare as Black · " +
    missing(["e4", "d4", "c4", "Nf3"]) +
    ". As White · " +
    missing(["e4 e5", "e4 c5", "e4 e6", "e4 c6", "d4 d5", "d4 Nf6"]);
}
window.addEventListener("progressLive286",({detail})=>{
 if(detail.changed.includes("gm-lines")){
   const previous=lines[editing];
   lines=JSON.parse(localStorage.getItem("gm-lines")||"[]");
   if(previous)editing=lines.findIndex(line=>JSON.stringify(line)===JSON.stringify(previous));
 }
 if(!el("book").classList.contains("hidden"))show();
});
window.addEventListener("visit", (e) => {
  if (e.detail === "book") show();
});
