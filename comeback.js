// Unranked practice. Session dates and recall intervals use whole UTC days.
export const dateKey = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
export const today = () => Math.floor(Date.now() / 86400000);
export const posKey = (fen) => fen.split(" ").slice(0, 4).join(" ");
export const patterns = {
  mateIn1: ["Mate in one", "Which escape squares are already covered?"],
  mateIn2: [
    "Mate in two",
    "Look for a check that leaves only one useful reply.",
  ],
  mateIn3: [
    "Mate in three",
    "Keep the king boxed in as you calculate the checks.",
  ],
  fork: ["Fork", "Find a square that attacks two targets at once."],
  pin: ["Pin", "Look for a defender that cannot leave its line."],
  discoveredAttack: [
    "Discovered attack",
    "Which piece could move with tempo and uncover an attack behind it?",
  ],
  sacrifice: [
    "Sacrifice",
    "Can giving up material open a line or dislodge a defender?",
  ],
  skewer: [
    "Skewer",
    "Look through a valuable target to a second piece behind it.",
  ],
  pawnEndgame: ["Pawn ending", "Count the moves to promotion for both sides."],
  rookEndgame: [
    "Rook ending",
    "Check the active rook moves and the passed pawns.",
  ],
};
const map = {
  "Missed checkmate": ["mateIn2", "mateIn1"],
  "Knight fork": ["fork"],
  "Prevent checkmate": ["mateIn2"],
  Promotion: ["pawnEndgame"],
  "Endgame technique": ["rookEndgame", "pawnEndgame"],
  "Find the capture": ["fork", "pin", "skewer"],
  "Find a forcing check": ["discoveredAttack", "mateIn2"],
  "Improve the position": ["pin", "skewer", "discoveredAttack"],
};
export const focusOptions = {
  auto: ["Recommended", []],
  mates: ["Checkmates", ["mateIn1", "mateIn2"]],
  tactics: ["Tactics", ["fork", "pin", "discoveredAttack", "skewer"]],
  endings: ["Endgames", ["pawnEndgame", "rookEndgame"]],
};
export function pool(rows) {
  const picks = rows
    .filter((r) => r[2].length === 3 && r[3] <= 1450)
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  if (picks.length !== 345)
    throw Error("Check the daily schedule before changing the bank.");
  return { all: rows, publicBoard: (d) => picks[((d % 345) + 345) % 345] };
}
export function publicCard(row) {
  const [id, fen, line, rating, theme] = row;
  return { id, fen, line, rating, theme, skill: patterns[theme][0] };
}
export function personalCard(c) {
  return {
    id: "mine",
    fen: c.fen,
    line: [c.bestU],
    skill: c.theme,
    theme: "mine",
    old: c.san,
    reply: c.reply || "",
    pv: c.pv || "",
  };
}
function choose(rows, day, level, avoid) {
  const candidates = rows.filter((r) => !avoid.has(posKey(r[1])));
  const usable = candidates.length ? candidates : rows;
  const tier = usable
    .slice()
    .sort((a, b) => Math.abs(a[3] - level) - Math.abs(b[3] - level))
    .slice(0, 22);
  return publicCard(tier[day % tier.length]);
}
export function schedule({
  bank,
  day,
  personal = [],
  memory = [],
  recent = [],
  focus = "auto",
  level = 800,
}) {
  const final = publicCard(bank.publicBoard(day)),
    q = posKey(final.fen);
  const deadline = memory
    .filter((m) => m.due <= day && posKey(m.card.fen) !== q)
    .sort((a, b) => a.due - b.due || a.stage - b.stage);
  const historic = new Set(memory.map((m) => posKey(m.card.fen)));
  const fresh = personal.filter(
    (c) => posKey(c.fen) !== q && !historic.has(posKey(c.fen)),
  );
  const avoid = new Set([...recent, q, ...historic]);
  const custom = focusOptions[focus]?.[1] || [];
  // Keep due reviews moving even as new games arrive.
  const recall = deadline.find((m) => m.card.id === "mine") || deadline[0];
  let first;
  if (recall && (!fresh.length || recall.card.id === "mine" || day % 2 === 0))
    first = recall.card;
  else if (fresh.length) first = personalCard(fresh[0]);
  else {
    const themes = custom.length
      ? custom
      : level < 950
        ? ["mateIn1"]
        : ["mateIn1", "fork", "mateIn2"];
    first = choose(
      bank.all.filter(
        (r) => themes.includes(r[4]) && r[2].length <= 3 && posKey(r[1]) !== q,
      ),
      day,
      level - 150,
      avoid,
    );
  }
  avoid.add(posKey(first.fen));
  const firstKey = posKey(first.fen);
  const related =
    first.id === "mine"
      ? map[first.skill] || ["fork"]
      : first.theme === "mateIn1"
        ? ["mateIn2"]
        : first.theme === "mateIn3"
          ? ["mateIn2"]
          : [first.theme];
  const themes = custom.length ? custom : related;
  const next = choose(
    bank.all.filter(
      (r) =>
        themes.includes(r[4]) &&
        r[2].length === 3 &&
        ![firstKey, q].includes(posKey(r[1])),
    ),
    day * 7 + 1,
    level + 75,
    avoid,
  );
  const prior = memory.find((m) => posKey(m.card.fen) === firstKey);
  return [
    {
      ...first,
      priorDay: prior?.day,
      previous: prior?.clean,
      previousMs: prior?.firstMs,
    },
    next,
    final,
  ];
}
export function nextReview(memory, card, day, clean, firstMs) {
  const key = posKey(card.fen),
    past = memory.find((m) => posKey(m.card.fen) === key);
  if (past?.day >= day) return memory;
  // An unassisted first try on a later day is the evidence of recall.
  const stage = clean ? (past?.stage || 0) + 1 : 0;
  const due = day + [1, 1, 3, 7, 21][Math.min(4, stage)];
  const keep = memory.filter((m) => posKey(m.card.fen) !== key);
  if (stage < 5) {
    const copy = { ...card };
    delete copy.priorDay;
    delete copy.previous;
    delete copy.previousMs;
    keep.push({
      card: copy,
      day,
      due,
      stage,
      clean,
      firstMs: clean ? firstMs : null,
    });
  }
  return keep.slice(-80);
}
export function saveRound(state, day, cards, results) {
  if (state.history.some((h) => h.day === day)) return state;
  const clean = results.filter((r) => r.clean).length;
  const retained = cards[0].priorDay != null && results[0].clean;
  const history = [
    ...state.history,
    {
      day,
      clean,
      retained,
      reviewed: cards[0].priorDay != null,
      positions: cards.map((c) => posKey(c.fen)),
    },
  ].slice(-35);
  const level = Math.max(
    650,
    Math.min(
      1800,
      (state.level || 800) + (clean === 3 ? 100 : clean <= 1 ? -75 : 0),
    ),
  );
  // Revisit one important position each day. Do not grow an impossible backlog.
  let memory = nextReview(
    state.memory,
    cards[0],
    day,
    results[0].clean,
    results[0].firstMs,
  );
  if (!results[1].clean) memory = nextReview(memory, cards[1], day, false);
  return { ...state, level, memory, history };
}
