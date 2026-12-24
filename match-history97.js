import {Chess} from "./assets/chess.mjs";

// Only call this on participant rows returned by lobby or academy_game_log.
// Local practice, PGN files and review snapshots have their own storage.
const finalResults = new Set(["1-0", "0-1", "1/2-1/2"]);
export function isMatch(row) {
  if (!row?.id || !finalResults.has(row.result) || row.waiting || row.aborted ||
      row.pgn || row.bot || row.isBot || row.practice || row.imported) return false;
  if (/\b(?:abort(?:ed)?|cancel(?:led|ed)?|void|no contest)\b/i.test(row.reason || "")) return false;
  if ([row.kind, row.mode, row.source, row.opponentType].some(value =>
    /^(?:bot|computer|ai|practice|local|import(?:ed)?|puzzle|lesson|drill)$/i.test(value))) return false;
  // Older lobby responses did not carry the rated flag. Their white field
  // identifies the participant, but we cannot guess a rating mode for them.
  return typeof row.rated === "boolean" || (row.rated === undefined && typeof row.white === "boolean");
}

const volatile = new Map();
function read(key) {
  if (volatile.has(key)) return volatile.get(key);
  try {
    const rows = JSON.parse(localStorage.getItem(key));
    return Array.isArray(rows) ? rows : [];
  } catch { return []; }
}
function addRecent(key, row, unique = false) {
  const old = read(key);
  if(typeof window!=='undefined'&&window.dispatchEvent&&window.academyLocalProfile!=='guest'){
    window.dispatchEvent(new CustomEvent('archive246',{detail:{owner:window.academyLocalProfile,op:'game',data:{...row,type:unique?'import':'practice'}}}));
  }
  const rows = [row, ...(unique ? old.filter(g => g?.pgn !== row.pgn || g.side !== row.side) : old)].slice(0, 20);
  try {
    localStorage.setItem(key, JSON.stringify(rows));
    volatile.delete(key);
  } catch {
    volatile.set(key, rows);
  }
}
const practiceKey = () => "gm-practice78:" + window.academyLocalProfile;
const importKey = () => "gm-import97:" + window.academyLocalProfile;
export function savePractice(row) {
  if (row?.pgn && Number.isFinite(row.stamp)) addRecent(practiceKey(), row);
}
export function saveImport(game, side, moves) {
  // Archive the main line without comments, links or player metadata.
  const result = game.getHeaders().Result;
  const copy = new Chess(moves[0].before);
  for (const move of moves) copy.move(move.lan);
  if (finalResults.has(result)) copy.setHeader("Result", result);
  addRecent(importKey(), {
    side, stamp: Date.now(), pgn: copy.pgn(), name: moves.slice(0, 6).map(m => m.san).join(" "),
  }, true);
}
export function localReviews() {
  const practice = practiceKey(), imports = importKey();
  const rows = [...read(practice).map(row => ({...row, type:"Practice"})),
    ...read(imports).map(row => ({...row, type:"Import"}))]
    .filter(g => typeof g.pgn === "string" && g.pgn && Number.isFinite(new Date(g.stamp).getTime()))
    .sort((a, b) => b.stamp - a.stamp);
  return {rows, temporary: volatile.has(practice) || volatile.has(imports)};
}
