const lessons = [
  [
    "C50",
    "Italian Game",
    "e2e4 e7e5 g1f3 b8c6 f1c4",
    "Develop rapidly and pressure f7.",
  ],
  [
    "C60",
    "Ruy Lopez",
    "e2e4 e7e5 g1f3 b8c6 f1b5",
    "Pressure the knight defending e5.",
  ],
  [
    "C45",
    "Scotch Game",
    "e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4",
    "Open the center early.",
  ],
  [
    "C25",
    "Vienna Game",
    "e2e4 e7e5 b1c3 g8f6",
    "Develop the queenside knight and retain flexibility.",
  ],
  [
    "C30",
    "King’s Gambit",
    "e2e4 e7e5 f2f4 e5f4",
    "Sacrifice a pawn for central activity.",
  ],
  [
    "B20",
    "Sicilian Defense",
    "e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4",
    "Create an asymmetric center.",
  ],
  [
    "B90",
    "Sicilian Najdorf",
    "e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6",
    "Control b5 and prepare queenside expansion.",
  ],
  [
    "C02",
    "French Advance",
    "e2e4 e7e6 d2d4 d7d5 e4e5 c7c5",
    "Challenge the advanced pawn chain.",
  ],
  [
    "B12",
    "Caro-Kann Advance",
    "e2e4 c7c6 d2d4 d7d5 e4e5 c8f5",
    "Develop the bishop before playing e6.",
  ],
  [
    "B01",
    "Scandinavian Defense",
    "e2e4 d7d5 e4d5 d8d5 b1c3 d5a5",
    "Challenge the center immediately.",
  ],
  [
    "B07",
    "Pirc Defense",
    "e2e4 d7d6 d2d4 g8f6 b1c3 g7g6",
    "Allow a center and prepare to undermine it.",
  ],
  [
    "B02",
    "Alekhine Defense",
    "e2e4 g8f6 e4e5 f6d5",
    "Invite pawn advances and attack the center later.",
  ],
  [
    "D06",
    "Queen’s Gambit",
    "d2d4 d7d5 c2c4",
    "Offer a flank pawn to challenge d5.",
  ],
  [
    "D35",
    "Queen’s Gambit Declined",
    "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6",
    "Maintain a solid central pawn structure.",
  ],
  [
    "D10",
    "Slav Defense",
    "d2d4 d7d5 c2c4 c7c6",
    "Support d5 while keeping the bishop free.",
  ],
  [
    "D02",
    "London System",
    "d2d4 d7d5 g1f3 g8f6 c1f4",
    "Develop the bishop outside the pawn chain.",
  ],
  [
    "E60",
    "King’s Indian Defense",
    "d2d4 g8f6 c2c4 g7g6 b1c3 f8g7",
    "Fianchetto the bishop and prepare central counterplay.",
  ],
  [
    "E20",
    "Nimzo-Indian Defense",
    "d2d4 g8f6 c2c4 e7e6 b1c3 f8b4",
    "Pin the knight and contest e4.",
  ],
  [
    "E15",
    "Queen’s Indian Defense",
    "d2d4 g8f6 c2c4 e7e6 g1f3 b7b6",
    "Prepare a queenside fianchetto.",
  ],
  [
    "D80",
    "Grünfeld Defense",
    "d2d4 g8f6 c2c4 g7g6 b1c3 d7d5",
    "Challenge White’s center with active pieces.",
  ],
  [
    "A10",
    "English Opening",
    "c2c4 e7e5 b1c3 g8f6",
    "Control d5 from the flank.",
  ],
  ["A05", "Réti Opening", "g1f3 d7d5 c2c4", "Challenge the center indirectly."],
  [
    "A80",
    "Dutch Defense",
    "d2d4 f7f5 g2g3 g8f6",
    "Control e4 and seek kingside activity.",
  ],
  ["A02", "Bird Opening", "f2f4 d7d5 g1f3", "Control e5 with a flank pawn."],
  [
    "A01",
    "Larsen Opening",
    "b2b3 e7e5 c1b2",
    "Develop the bishop on the long diagonal.",
  ],
].map((x, i) => ({
  id: i,
  eco: x[0],
  name: x[1],
  line: x[2].split(" "),
  desc: x[3],
}));
lessons.push(
  ...[
    [
      "C54",
      "Italian: Giuoco Piano",
      "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d4",
    ],
    ["C55", "Italian: Two Knights", "e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3"],
    ["C51", "Evans Gambit", "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4 c5b4 c2c3"],
    ["C65", "Berlin Defense", "e2e4 e7e5 g1f3 b8c6 f1b5 g8f6"],
    ["B33", "Sveshnikov", "e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e5"],
    [
      "B70",
      "Sicilian Dragon",
      "e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6",
    ],
    ["B23", "Closed Sicilian", "e2e4 c7c5 b1c3 b8c6 g2g3"],
    ["C01", "French Exchange", "e2e4 e7e6 d2d4 d7d5 e4d5 e6d5"],
    ["C03", "French Tarrasch", "e2e4 e7e6 d2d4 d7d5 b1d2"],
    ["B13", "Caro-Kann Exchange", "e2e4 c7c6 d2d4 d7d5 e4d5 c6d5"],
    ["B18", "Caro-Kann Classical", "e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5"],
    ["D20", "Queens Gambit Accepted", "d2d4 d7d5 c2c4 d5c4 g1f3"],
    ["D43", "Semi-Slav", "d2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 e7e6"],
    [
      "E90",
      "Kings Indian Classical",
      "d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3",
    ],
    ["A57", "Benko Gambit", "d2d4 g8f6 c2c4 c7c5 d4d5 b7b5"],
  ].map((x, i) => ({
    id: 25 + i,
    eco: x[0],
    name: x[1],
    line: x[2].split(" "),
    desc: "Study this variation, then recall the move order.",
  })),
);
const $ = (id) => (globalThis.academyViews ?? document).getElementById(id);
let saved = {};
try {
  saved = JSON.parse(localStorage.getItem("gm-academy-v1") || "{}");
} catch {}
window.addEventListener("progressLive286",({detail:{changed}})=>{
 if(changed.includes('gm-academy-v1'))saved=JSON.parse(localStorage.getItem('gm-academy-v1')||'{}');
});
let storageOK = true;
function save() {
  try {
    localStorage.setItem("gm-academy-v1", JSON.stringify(saved));
  } catch {
    storageOK = false;
  }
}
const today = () => new Date().toLocaleDateString("en-CA");
const due = (x) => !saved[x.id] || saved[x.id].due <= Date.now();
// Mastery is permanent. Repetition scheduling still uses the current streak.
function mastered117(record) {
  return record?.mastered117 === true || record?.level >= 3;
}
window.openingMastery117 = () => lessons.map(({id,name,eco})=>{
  const r=saved[id];
  return {id,name,eco,earned:mastered117(r),streak:Math.min(3,r?.level||0),
    drill:()=>{if(!window.inMatch)openLesson(id,true);}};
});
window.openingGuide84=tier=>{
  const lines=lessons.slice().sort((a,b)=>a.line.length-b.line.length);
  const group=tier==="Beginner"?lines.slice(0,12):tier==="Intermediate"?lines.slice(12,26):lines.slice(26);
  const line=group.find(due)||group[0];
  return {name:line.name,done:!due(line),open:()=>{if(!window.inMatch)openLesson(line.id);}};
};
const glyph = {
  K: "♔",
  Q: "♕",
  R: "♖",
  B: "♗",
  N: "♘",
  P: "♙",
  k: "♚",
  q: "♛",
  r: "♜",
  b: "♝",
  n: "♞",
  p: "♟︎",
};
const files = "abcdefgh";
const openingPieceNames = {k:"king", q:"queen", r:"rook", b:"bishop", n:"knight", p:"pawn"};
let lesson = lessons[0],
  mode = "learn",
  color = "w",
  step = 0,
  selected = "",
  mistakes = 0,
  hints = 0,
  finished = false,
  feedback = "",
  hinted = false,
  timer = null;
function initial() {
  let b = {};
  for (let i = 0; i < 8; i++) {
    b[files[i] + "8"] = "rnbqkbnr"[i];
    b[files[i] + "7"] = "p";
    b[files[i] + "2"] = "P";
    b[files[i] + "1"] = "RNBQKBNR"[i];
  }
  return b;
}
function rulesAtStep() {
  if (!window.AcademyRules) return null;
  const g = new window.AcademyRules();
  for (const m of lesson.line.slice(0, step)) g.move(m);
  return g;
}
function position() {
  const g = rulesAtStep();
  if (g) {
    const b = {};
    for (const p of g.board().flat().filter(Boolean))
      b[p.square] = p.color === "w" ? p.type.toUpperCase() : p.type;
    return b;
  }
  let b = initial();
  for (let i = 0; i < step; i++) {
    let m = lesson.line[i],
      f = m.slice(0, 2),
      t = m.slice(2, 4);
    b[t] = b[f];
    delete b[f];
  }
  return b;
}
function page(p) {
  if(p==="tactics"||p==="starter97"||p==="captures")p="paths";
  if(window.academyLocalProfile==="guest" && window.openAccess90 && ["online","account","circle"].includes(p)){
    window.openAccess90(false,p);
    return;
  }
  if (window.inMatch && p !== "online") {
    $("netState").textContent =
      "Finish or resign your live game before switching to training.";
    return;
  }
  if ($(p)?.classList.contains("hidden") || p === "home") window.scrollTo(0, 0);
  if (!window.academyViews.mount(p)) return;
  window.dispatchEvent(new CustomEvent("visit", { detail: p }));
  document
    .querySelectorAll("nav button")
    .forEach((e) => e.classList.toggle("active", e.dataset.page === p));
  if (p === "library") { dashboard(); library(); }
  if (p === "review") reviews();
}
// Only direct navigation resets a lesson or an exam to regular puzzles.
// In-session activity uses page("lab") with its own board already prepared.
function openDestination97(id) {
  if (id === "lab" && !window.inMatch && window.openPuzzleLab97)
    return window.openPuzzleLab97();
  page(id);
}
document
  .querySelectorAll("nav button")
  .forEach((e) => (e.onclick = () => openDestination97(e.dataset.page)));
function dashboard() {
  let records = Object.values(saved),
    passed = records.filter((r) => r.level > 0).length,
    attempts = records.reduce((s, r) => s + (Number(r.attempts) || 0), 0),
    daily = records.reduce(
      (s, r) => s + (r.day === today() ? Number(r.daily) || 0 : 0),
      0,
    );
  $("openingDrills").innerHTML = `
    <div class="lesson62">
      <div><h2>Opening drills</h2><p>${daily} of 5 completed today</p></div>
      <button class="primary" data-lesson="${(lessons.find(due) || lessons[0]).id}">${daily ? "Continue" : "Start drill"}</button>
      <details><summary>My opening progress</summary>
        <p>${passed} of ${lessons.length} lines recalled · ${attempts} drills completed</p>
        <button data-go="review">Review queue (${lessons.filter(due).length})</button>
        <button data-go="catalog">Opening catalog</button>
      </details>
    </div>
    ${storageOK ? "" : "<p role='alert'>Browser storage is unavailable. Progress cannot be saved locally.</p>"}`;
}
// Editorial recommendations: teaching value, not a statistical win-rate ranking.
const recommendedOpenings = [
  [0, "White · Start here", "Learn development, central control and king safety."],
  [15, "White · Beginner", "Build a repeatable setup with clear plans."],
  [12, "White · Next step", "Learn central pawn tension and positional play."],
  [8, "Black vs 1.e4 · Beginner", "Practice solid development and pawn structure."],
  [13, "Black vs 1.d4 · Beginner", "Learn a reliable central defense."],
  [1, "White · Intermediate", "Explore long-term pressure and strategic plans."],
  [5, "Black vs 1.e4 · Intermediate", "Learn active counterplay in asymmetric positions."],
  [17, "Black vs 1.d4 · Advanced", "Study piece activity and flexible pawn structures."]
];
function library() {
  const q = $("search").value.trim().toLowerCase();
  const matches = lessons.filter(x => (x.name + " " + x.eco).toLowerCase().includes(q));
  const card = (x, recommendation) =>
    `<button class="lesson" data-lesson="${x.id}"><small>${x.eco} · ${saved[x.id]?.level ? "Recall level " + Number(saved[x.id].level) : "New"}</small><b>${x.name}</b>${mastered117(saved[x.id])?'<span class="mastered117">♛ Mastered</span>':""}${recommendation ? '<small style="display:block;color:inherit;margin-bottom:6px">' + recommendation[1] + '</small>' + recommendation[2] : x.desc}</button>`;
  const featured = recommendedOpenings.filter(r => matches.some(x => x.id === r[0]));
  const remaining = matches.filter(x => !featured.some(r => r[0] === x.id));
  $("cards").style.display = "block";
  $("cards").innerHTML = (featured.length ? '<div class="panel"><h3>Recommended openings</h3><p class="muted">Choose a line to practice.</p><div class="library">' + featured.map(r => card(lessons[r[0]],r)).join("") + '</div></div>' : "") +
    (remaining.length ? '<details class="fold78"'+(q?' open':'')+'><summary>More openings · '+remaining.length+'</summary><div class="library">' + remaining.map(x => card(x)).join("") + '</div></details>' : "") +
    (!matches.length ? '<p>No matching openings.</p>' : "");
}
$("search").oninput = library;
function reviews() {
  $("review").innerHTML =
    '<div class="panel"><h2>Review queue</h2><p class="muted">New lines and scheduled repetitions.</p></div><div class="library">' +
    lessons
      .filter(due)
      .map(
        (x) =>
          `<button class="lesson" data-lesson="${x.id}" data-exam="yes"><b>${x.name}</b>${saved[x.id] ? "Review due" : "New lesson"}</button>`,
      )
      .join("") +
    "</div>";
  const list = $("review").querySelector(".library");
  if (list.childElementCount > 8) {
    const extra = document.createElement("details");
    extra.className = "fold78";
    extra.innerHTML = "<summary>More reviews · "+(list.childElementCount-8)+"</summary><div class=library></div>";
    extra.lastElementChild.append(...[...list.children].slice(8));
    list.after(extra);
  }
  if (!lessons.some(due)) $("review").innerHTML += "<p>All caught up!</p>";
}
function openLesson(id, drill = false) {
  lesson = lessons[id];
  mode = drill ? "drill" : "learn";
  reset();
  page("train");
}
function reset() {
  clearTimeout(timer);
  step = 0;
  selected = "";
  mistakes = 0;
  hints = 0;
  finished = false;
  hinted = false;
  feedback = "";
  render();
  auto();
}
function turn() {
  return step % 2 ? "b" : "w";
}
function auto() {
  clearTimeout(timer);
  if (mode === "drill" && step < lesson.line.length && turn() !== color)
    timer = setTimeout(() => advance(), 350);
}
function advance() {
  if (step >= lesson.line.length) return;
  window.academySound?.play(step + 1 === lesson.line.length ? "win" : "move");
  step++;
  selected = "";
  hinted = false;
  feedback = "";
  if (step === lesson.line.length) {
    finished = true;
    if (mode === "drill") {
      window.dispatchEvent(new Event("openingFinished125"));
      let r = saved[lesson.id] || { level: 0, attempts: 0 };
      let clean = !mistakes && !hints;
      if (clean) window.reward?.("opening-" + lesson.id);
      let level = clean ? Math.min(7, r.level + 1) : 0;
      let days = [0, 1, 3, 7, 14, 30, 60, 90][level];
      saved[lesson.id] = {
        level,
        mastered117: mastered117(r) || level >= 3,
        attempts: r.attempts + 1,
        due: Date.now() + days * 86400000,
        day: today(),
        daily: (r.day === today() ? Number(r.daily) || 0 : 0) + 1,
      };
      save();
      feedback = clean
        ? "Perfect recall! Next review in " + days + " day(s)."
        : "Drill complete. Repeat this line for clean recall.";
      if (!mastered117(r)) feedback += level >= 3 ? " Mastery badge earned for "+lesson.name+"!" : " Mastery streak "+level+"/3.";
      window.dispatchEvent(new Event("save85"));
    } else feedback = "Lesson complete. Try a recall drill.";
  }
  render();
  auto();
}
function trainingSquareTap(s) {
  if (finished || (mode === "drill" && turn() !== color)) return;
  let b = position(),
    p = b[s],
    own = p && (p === p.toUpperCase()) === (turn() === "w");
  if (own) {
    selected = s;
    render();
    return;
  }
  if (!selected) return;
  let m = selected + s;
  if (m === lesson.line[step]) advance();
  else {
    if (mode === "drill") mistakes++;
    window.academySound?.play("incorrect");
    feedback = "Legal, but outside the training line. Try again.";
    try {
      rulesAtStep()?.move(m);
    } catch {
      feedback = "Illegal move. Try a marked destination.";
    }
    selected = "";
    render();
  }
}
function render() {
  const g = rulesAtStep(),
    last = g?.history({ verbose: true }).at(-1),
    targets =
      selected && g
        ? g.moves({ square: selected, verbose: true }).map((x) => x.to)
        : [];
  let b = position(),
    expected = lesson.line[step] || "";
  $("board").innerHTML = Array.from({ length: 64 }, (_, i) => {
    if (color === "b") i = 63 - i;
    let f = files[i % 8],
      r = 8 - Math.floor(i / 8),
      s = f + r,
      p = b[s] || "",
      show = (mode === "learn" || hinted) && expected.slice(0, 2) === s;
    return `<button aria-label="${s} ${p ? (p === p.toUpperCase() ? "White " : "Black ") + openingPieceNames[p.toLowerCase()] : "empty"}" class="sq ${targets.includes(s) ? "legal" : ""} ${last && [last.from, last.to].includes(s) ? "last" : ""} ${(Math.floor(i / 8) + (i % 8)) % 2 ? "dark" : "light"} ${p && p === p.toUpperCase() ? "white" : "black"} ${selected === s || show ? "selected" : ""}" data-square="${s}">${glyph[p] || ""}<span class="coord">${s}</span></button>`;
  }).join("");
  $("board")
    .querySelectorAll("[data-square]")
    .forEach((b) => {
      b.onclick = () => trainingSquareTap(b.dataset.square);
    });
  if(g)window.ground233?.($("board"),g,color==="b",last,{
    locked:finished || (mode==="drill" && turn()!==color),alwaysSelect:true,
    hint:(mode==="learn"||hinted)&&expected?[expected.slice(0,2)]:[]
  });
  $("name").textContent = lesson.name;
  $("eco").textContent = lesson.eco;
  $("desc").textContent = lesson.desc;
  $("turn").textContent = finished
    ? "Line complete"
    : turn() === "w"
      ? "White to move"
      : "Black to move";
  $("instruction").textContent = finished
    ? ""
    : mode === "learn" || hinted
      ? "Play " + expected.slice(0, 2) + " → " + expected.slice(2, 4)
      : turn() === color
        ? "Recall the next move."
        : "Opponent responding…";
  $("feedback").textContent = feedback;
  $("bar").style.width = (step / lesson.line.length) * 100 + "%";
  $("moves").textContent = lesson.line
    .slice(0, step)
    .map(
      (m, i) =>
        (i % 2 === 0 ? Math.floor(i / 2) + 1 + ". " : "") +
        m.slice(0, 2) +
        "–" +
        m.slice(2),
    )
    .join(" ");
  $("errors").textContent = "Mistakes: " + mistakes + " · Hints: " + hints;
  $("next").disabled = mode === "drill" || finished;
  $("back").disabled = mode === "drill" || step === 0;
  $("hint").disabled = finished || (mode === "drill" && turn() !== color);
  $("learn").classList.toggle("active", mode === "learn");
  $("drill").classList.toggle("active", mode === "drill");
}
$("next").onclick = advance;
$("back").onclick = () => {
  if (step) {
    step--;
    finished = false;
    feedback = "";
    selected = "";
    render();
  }
};
$("hint").onclick = () => {
  if (!hinted && mode === "drill") hints++;
  hinted = true;
  render();
};
$("restart").onclick = reset;
$("learn").onclick = () => {
  mode = "learn";
  reset();
};
$("drill").onclick = () => {
  mode = "drill";
  reset();
};
$("color").onchange = (e) => {
  color = e.target.value;
  reset();
};
dashboard();
render();
document.addEventListener("click", (e) => {
  const button = e.target.closest("button[data-go],button[data-lesson]");
  if (!button) return;
  if (button.dataset.go) openDestination97(button.dataset.go);
  else openLesson(Number(button.dataset.lesson), button.dataset.exam === "yes");
});
