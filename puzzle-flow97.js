// Lab exercises are identified by their position. Keep the original bank intact
// for lessons, dates and exams that already use its IDs and ordering.
export const positionKey = fen => fen.trim().split(/\s+/).slice(0, 4).join(" ");
// A personal training estimate, not a competitive or population-calibrated Elo.
// Source puzzle difficulty affects the expected success rate; one first
// result per position matters, not the number of mistakes or retries.
export function puzzleRatingAfter(rating, difficulty, clean) {
  if (!Number.isFinite(rating) || !Number.isFinite(difficulty) || typeof clean !== "boolean") return rating;
  const expected = 1 / (1 + 10 ** ((difficulty - rating) / 400));
  return Math.max(400, Math.min(2600, Math.round(rating + 64 * (Number(clean) - expected))));
}
const bits = "0123456789abcdef";
function has(mask, index) {
  return !!(parseInt(mask?.[index >> 2], 16) & (1 << (index % 4)));
}
function put(mask, index, value) {
  const i = index >> 2, flag = 1 << (index % 4);
  mask = (mask || "").padEnd(i + 1, "0");
  const old = parseInt(mask[i], 16);
  return mask.slice(0, i) + bits[value ? old | flag : old & ~flag] + mask.slice(i + 1);
}
const count = mask => {
  let n = 0;
  for (const c of mask || "") n += [0,1,1,2,1,2,2,3,1,2,2,3,2,3,3,4][parseInt(c,16)] || 0;
  return n;
};

// "seen" is a profile-scoped device preference, including skips. Wins and
// recovery are in the synced study record. An immutable 1k expansion pack
// costs at most 500 hex characters of sync space for both sets combined.
export class PuzzleFlow {
  constructor(rows, state, snapshot = {}) {
    this.state = state;
    this.snapshot = snapshot && typeof snapshot === "object" && !Array.isArray(snapshot) ? snapshot : {};
    if (!this.snapshot.groups || typeof this.snapshot.groups !== "object") this.snapshot.groups = {};
    this.rows = [];
    this.entries = new Map();
    this.loaded = new Set();
    this.positions = new Map();
    this.catalog = [];
    this.recent = [];
    this.reviewed = new Set();
    this.add(rows);
    this.core = this.rows.slice();
  }
  add(rows, name = "") {
    const key = name ? "s-" + name : "core-" + rows.length;
    if (this.loaded.has(key) || !rows.length) return;
    const old = this.snapshot.groups[key];
    const restore = typeof old?.seen !== "string" || !old?.byTopic || typeof old.byTopic !== "object";
    this.loaded.add(key);
    if (restore) this.snapshot.groups[key] = {seen:"", byTopic:{}};
    rows.forEach((row, index) => {
      const [id, fen] = row;
      if (this.entries.has(id)) return;
      const pos = positionKey(fen);
      let entry = this.positions.get(pos);
      if (entry) {
        // Honor an older clean solve or mistake under a second puzzle ID.
        entry.aliases.push(id);
        this.entries.set(id, entry);
        return;
      }
      entry = {index, key, row, aliases:[id], extra:!!name};
      this.positions.set(pos, entry);
      this.entries.set(id, entry);
      this.rows.push(row);
    });
    // The device queue can predate a cloud restore. Merge remote activity
    // into the first cycle without erasing skips or replaying an old cycle.
    for (const row of rows) {
      if (this.won(row[0]) || this.missed(row[0])) this.mark(row, false, true);
    }
  }
  won(id) {
    const e = this.entries.get(id);
    if (!e) return !!this.state.wins[id];
    if (e.extra) return has(this.state.puzzle97?.[e.key]?.wins, e.index);
    return e.aliases.some(alias => !!this.state.wins[alias]);
  }
  missed(id) {
    const e = this.entries.get(id);
    if (!e) return false;
    if (e.extra) return has(this.state.puzzle97?.[e.key]?.misses, e.index);
    return e.aliases.some(alias => {
      const record = this.state.tries[alias];
      return record?.review97 ?? (!!record?.errors && !this.won(id));
    });
  }
  // Called immediately before recording the first clean win or first miss.
  // Existing mastery/miss bits are the durable eligibility record, including
  // expansion packs and aliases of the same board. No new sync fields.
  rateFirst(id, clean) {
    const e = this.entries.get(id);
    if (!e || this.won(id) || this.missed(id)) return this.state.rating;
    this.state.rating = puzzleRatingAfter(this.state.rating, e.row[3], clean);
    return this.state.rating;
  }
  recordKey(id) {
    const e = this.entries.get(id);
    return e?.extra ? "extra97-" + e.row[4] : id;
  }
  recovery(id, value) {
    const e = this.entries.get(id);
    if (!e) return;
    if (e.extra) {
      const pack = ((this.state.puzzle97 ||= {})[e.key] ||= {wins:"", misses:""});
      pack.misses = put(pack.misses, e.index, value);
    } else {
      for (const alias of e.aliases) {
        if (this.state.tries[alias]) this.state.tries[alias].review97 = value;
      }
    }
  }
  creditExtra(id, date) {
    const e = this.entries.get(id);
    if (!e?.extra || this.won(id)) return false;
    const pack = ((this.state.puzzle97 ||= {})[e.key] ||= {wins:"", misses:""});
    pack.wins = put(pack.wins, e.index, true);
    const totals = this.state.tries[this.recordKey(id)];
    totals.mastered = (totals.mastered || 0) + 1;
    this.state.bonus = (this.state.bonus || 0) + 10;
    this.state.days[date] = (this.state.days[date] || 0) + 1;
    return true;
  }
  report() {
    const stats = new Map();
    const total = theme => {
      if (!stats.has(theme)) stats.set(theme, {theme, mastered:0, total:0});
      return stats.get(theme);
    };
    let recovery = 0;
    for (const [id,,,,theme] of this.core) {
      const skill = total(theme);
      skill.total++;
      if (this.won(id)) skill.mastered++;
      if (this.missed(id)) recovery++;
    }
    for (const set of this.catalog) {
      for (const [theme, n] of Object.entries(set.motifs)) total(theme).total += n;
    }
    for (const pack of Object.values(this.state.puzzle97 || {})) recovery += count(pack.misses);
    const motifs = [...stats.values()];
    for (const skill of motifs) {
      skill.mastered += this.state.tries["extra97-" + skill.theme]?.mastered || 0;
      skill.total = Math.max(skill.total, skill.mastered);
    }
    return {rating:this.state.rating, recovery, motifs,
      total:motifs.reduce((n, s) => n + s.total, 0),
      mastered:motifs.reduce((n, s) => n + s.mastered, 0)};
  }
  pack({target, theme, review}) {
    const distance = s => Math.max(0, s.low - target, target - s.high);
    return this.catalog.filter(set => {
      const key = "s-" + set.name;
      if (this.loaded.has(key)) return false;
      if (review) return count(this.state.puzzle97?.[key]?.misses) > 0;
      const group = this.snapshot.groups[key];
      if (!group && count(this.state.puzzle97?.[key]?.wins) === set.count) return false;
      return theme ? count(group?.byTopic?.[theme]) < (set.motifs[theme] || 0)
        : count(group?.seen) < set.count;
    }).sort((a,b) => distance(a) - distance(b))[0];
  }
  // Previewing the dashboard must never consume a position. A mixed cycle and
  // each focus cycle are independent so completing a small theme cannot
  // reopen its positions in the larger mixed queue.
  choose({target, theme = "", previous, review = false}, recycle = false) {
    const weakness = new Map();
    for (const record of Object.values(this.state.tries)) {
      const gap = Math.max(0, record.errors - record.clean);
      weakness.set(record.theme, Math.min(120, (weakness.get(record.theme) || 0) + 15 * gap));
    }
    const prev = this.entries.get(previous);
    let chosen, best = Infinity;
    for (const row of this.rows) {
      const [id,,,rating,topic] = row;
      const e = this.entries.get(id);
      if (review) {
        if (!this.missed(id) || (!recycle && this.reviewed.has(id))) continue;
      } else {
        if (theme && theme !== topic) continue;
        const q = this.snapshot.groups[e.key];
        if (!recycle && has(theme ? q.byTopic[theme] : q.seen, e.index)) continue;
      }
      const score = Math.abs(rating - target) + (prev === e ? 10000 : 0)
        + (review || theme ? 0 : (this.recent.includes(topic) ? 90 : 0) - (weakness.get(topic) || 0))
        + (recycle && !review && this.won(id) ? 3000 : 0);
      if (score < best) { best = score; chosen = row; }
    }
    return chosen;
  }
  reset({review, theme}) {
    if (review) { this.reviewed.clear(); return; }
    for (const [key,group] of Object.entries(this.snapshot.groups)) {
      if (!this.catalog.length && !this.loaded.has(key)) continue;
      (group.cycled ||= {})[theme || "mixed"] = true;
      if (theme) delete group.byTopic[theme];
      else group.seen = "";
    }
  }
  mark(row, review = false, seed = false) {
    const entry = this.entries.get(row[0]);
    if (!entry) return;
    if (review) this.reviewed.add(row[0]);
    const q = this.snapshot.groups[entry.key], theme = entry.row[4];
    if (!seed || !q.cycled?.mixed) q.seen = put(q.seen, entry.index, true);
    if (!seed || !q.cycled?.[theme]) q.byTopic[theme] = put(q.byTopic[theme], entry.index, true);
    if (!seed) this.recent = [...this.recent.slice(-3), theme];
  }
}
