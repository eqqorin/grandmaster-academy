import { Chess } from "./assets/chess.mjs";
import { puzzles } from "./library-data.js?v=76";
import { PuzzleFlow, positionKey } from "./puzzle-flow97.js?v=156";
import { catalog97, loadExtra97 } from "./extra97.js?v=97";
import { analyzePuzzle97 } from "./puzzle-analysis97.js?v=97";

const uci = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const valid = p => typeof p?.fen === "string" && p.fen.length <= 110 &&
  Array.isArray(p.moves) && p.moves.length && p.moves.length <= 128 &&
  p.moves.every(m => typeof m === "string" && uci.test(m));
const number = n => Number.isSafeInteger(n) && n > 0 ? n : 0;
const profile = () => window.academyLocalProfile || "guest";
const memory = new Map();
const device = {
  getItem(k) { return memory.get(k) ?? localStorage.getItem(k); },
  setItem(k,v) {
    try { localStorage.setItem(k,v); memory.delete(k); }
    catch { memory.set(k,v); }
  }
};

// Store a complete copy so retries also work offline when a pack is evicted.
// No study progress, puzzle rating or match history lives in this record.
export class PuzzleArchive99 {
  constructor(owner, store = device) {
    this.store = store;
    this.key = "gm84:" + owner + ":puzzles99";
  }
  read(suffix = "") {
    try { return JSON.parse(this.store.getItem(this.key + suffix)) || {}; }
    catch { return {}; }
  }
  save(value, suffix = "") {
    try { this.store.setItem(this.key + suffix, JSON.stringify(value)); } catch {}
  }
  snapshot() {
    const {entries,best,total} = this.read();
    return {entries:Array.isArray(entries) ? entries.filter(valid).slice(0,50) : [],
      best:number(best), total:number(total)};
  }
  record(puzzle, result, san = "", streak = 0) {
    if (!valid(puzzle)) return;
    const {fen,moves,title,rating,mode} = puzzle;
    const data = this.snapshot(), key = positionKey(fen);
    const old = data.entries.find(p => positionKey(p.fen) === key);
    const mistakes = number(old?.mistakes) + Number(result === "miss");
    const solved = result === "solved";
    const row = {fen, moves:[...moves], title, rating, mode, solved, mistakes,
      lastMiss:result === "miss" ? san : old?.lastMiss,
      time:Date.now(), retried:!!puzzle.retried};
    data.entries = [row, ...data.entries.filter(p => positionKey(p.fen) !== key)].slice(0,50);
    if (solved && streak > 0 && mode === "Survival" && !row.retried) {
      data.total++;
      data.best = Math.max(streak,data.best);
    }
    this.save(data);
    if(this.store===device&&typeof window!=='undefined'&&window.dispatchEvent&&profile()!=='guest'&&this.key==='gm84:'+profile()+':puzzles99'){
      window.dispatchEvent(new CustomEvent('archive246',{detail:{owner:profile(),op:'puzzle',data:row}}));
    }
    return row;
  }
}
export function recordPuzzle99(puzzle, result, san) {
  if (!window.inMatch) return new PuzzleArchive99(profile()).record(puzzle,result,san);
}

// A board owns its moves. Even an alternate mating finish must replay the
// actual line the player found, including the automatic defensive replies.
export class Attempt99 {
  constructor(puzzle) {
    this.puzzle = puzzle;
    this.game = new Chess(puzzle.fen);
    this.index = 0;
    this.done = false;
  }
  play(move) {
    if (this.done) return;
    const game = this.game, moves = this.puzzle.moves;
    const m = game.move(move);
    if (m.lan !== moves[this.index] && !game.isCheckmate()) {
      game.undo();
      return {result:"miss",san:m.san};
    }
    this.index++;
    if (this.index < moves.length && !game.isCheckmate()) game.move(moves[this.index++]);
    this.done = this.index >= moves.length || game.isCheckmate();
    if (!this.done) return {result:"continue"};
    return {result:"solved",san:m.san,moves:game.history({verbose:true}).map(m => m.lan)};
  }
}

export const nextMilestone99 = n => [5,10,25,50,100].find(x => x > n) || (Math.floor(n / 50) + 1) * 50;
export class Survival99 {
  constructor(rows, archive, blocked) {
    this.archive = archive;
    this.streak = 0;
    this.stopped = false;
    this.seen = new Set(archive.snapshot().entries.map(p => positionKey(p.fen)));
    if (blocked) this.seen.add(positionKey(blocked));
    const queue = archive.read(":queue");
    try { this.flow = new PuzzleFlow(rows,{wins:{},tries:{}},queue); }
    catch { this.flow = new PuzzleFlow(rows,{wins:{},tries:{}}); }
  }
  pick() {
    if (this.stopped || this.current) return;
    this.target = Math.min(2600,600 + this.streak * 40);
    let row;
    // Quarantine recent training positions, including any just loaded from a pack.
    while ((row = this.flow.choose({target:this.target}))) {
      this.flow.mark(row);
      const [,fen,moves,rating,theme] = row;
      if (this.seen.has(positionKey(fen))) continue;
      this.seen.add(positionKey(fen));
      this.archive.save(this.flow.snapshot,":queue");
      this.current = {fen,moves,rating,title:theme.replace(/([A-Z])/g," $1"),mode:"Survival"};
      return this.current;
    }
  }
  finish(outcome) {
    if (this.stopped || !this.current || !outcome || outcome.result === "continue") return;
    const puzzle = this.current;
    this.current = null;
    if (outcome.result === "solved") {
      this.streak++;
      puzzle.moves = outcome.moves;
    } else this.stopped = true;
    return this.archive.record(puzzle,outcome.result,outcome.san,this.streak);
  }
}

function add(parent,tag,text,id) {
  const element = document.createElement(tag);
  if (id) element.id = id;
  if (text) element.textContent = text;
  parent.append(element);
  return element;
}
function button(parent,label,click,id) {
  const b = add(parent,"button",label,id);
  b.type = "button";
  b.onclick = click;
  return b;
}
const side = c => c === "w" ? "White" : "Black";
const names = {p:"pawn",n:"knight",b:"bishop",r:"rook",q:"queen",k:"king"};
let activeRun, closeDialog, refresh;

function open99(survival,current) {
  if (window.inMatch) return;
  closeDialog?.();
  const owner = profile(), archive = new PuzzleArchive99(owner);
  const dialog = add(document.body,"dialog","","puzzleHistory99");
  dialog.setAttribute("aria-labelledby","phTitle99");
  const header = add(dialog,"header");
  const title = add(header,"h2",survival ? "Puzzle Survival" : "Puzzle history","phTitle99");
  const exit = button(header,"Close",close,"phClose99");
  const body = add(dialog,"div","","phBody99");
  const open = () => dialog.open && profile() === owner && !window.inMatch;
  const blocked = p => current() && positionKey(p.fen) === positionKey(current());
  let generation = 0;
  function close() {
    if (closeDialog !== close) return;
    closeDialog = activeRun = undefined;
    dialog.close();
    dialog.remove();
    refresh?.();
  }
  function page(heading) {
    ++generation;
    title.textContent = heading;
    body.replaceChildren();
    dialog.scrollTop = 0;
  }
  function analyze(parent,p) {
    if (!p.solved || blocked(p)) return;
    button(parent,"Analyze",() => {
      if (open() && !blocked(p)) analyzePuzzle97(p);
    }).className = "phAnalyze99";
  }
  function retry(parent,p) {
    button(parent,"Retry",() => {
      if (open() && !blocked(p)) board({...p,retried:true});
    }).className = "phRetry99";
  }
  function history() {
    page("Puzzle history");
    exit.textContent = "Close";
    const list = archive.snapshot().entries;
    add(body,"p",list.length ? "Last 50 positions on this device. Retries don’t change your rating or streak."
      : "Solve, miss or skip a puzzle to see it here.");
    for (const p of list) {
      const row = add(body,"article");
      const info = add(row,"div");
      const result = p.solved ? "Solved" : p.mistakes ? "Missed" : "Skipped";
      const label = blocked(p) ? "Current puzzle" : result + (p.retried ? " on retry" : "");
      add(info,"strong",label + " · " + p.mode);
      const date = new Date(p.time).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
      add(info,"small",[date,side(p.fen.split(" ")[1]),p.rating].filter(Boolean).join(" · "));
      if (p.mistakes) add(info,"small",p.mistakes + (p.mistakes === 1 ? " miss" : " misses") + " · Last tried " + p.lastMiss);
      const actions = add(row,"div");
      if (blocked(p)) button(actions,"Resume",close);
      else { retry(actions,p); analyze(actions,p); }
    }
  }
  function board(p,run) {
    page(run ? "Puzzle Survival" : "Retry puzzle");
    const id = generation;
    let attempt;
    try { attempt = new Attempt99(p); }
    catch { return add(body,"p","This saved position couldn’t be loaded."); }
    const game = attempt.game, black = game.turn() === "b";
    const line = add(body,"strong","","phStats99");
    const status = add(body,"div",side(game.turn()) + " to move","phStatus99");
    status.setAttribute("role","status");
    const grid = add(body,"div","","phBoard99");
    const actions = add(body,"div","","phActions99");
    if (run) {
      const n = run.streak, goal = nextMilestone99(n);
      line.textContent = "Streak " + n + " · Best " + archive.snapshot().best +
        (n && nextMilestone99(n-1) === n ? " · Milestone reached!" : " · Next milestone " + goal);
      add(body,"small","One mistake ends the run. No clock or rating changes.");
    } else {
      line.textContent = p.mode + " · Practice only";
      button(body,"Back to history",history,"phBack99");
    }
    let selected = "", pending = false;
    function move(m) {
      if (id !== generation || !open() || pending || attempt.done) return;
      pending = true;
      actions.replaceChildren();
      selected = "";
      let outcome;
      try { outcome = attempt.play(m); }
      catch { status.textContent = "This puzzle line could not be replayed."; return; }
      draw();
      if (outcome.result === "continue") {
        status.textContent = "Correct · " + side(game.turn()) + " to move";
        pending = false;
        return;
      }
      const entry = run ? run.finish(outcome) :
        archive.record({...p,moves:outcome.moves || p.moves},outcome.result,outcome.san);
      if (outcome.result === "miss") {
        window.academySound?.play("incorrect");
        if (run) {
          exit.textContent = "Close";
          status.textContent = outcome.san + " missed · Run over at " + run.streak;
          activeRun = undefined;
          retry(actions,entry);
          button(actions,"New run",start,"phNew99");
          button(actions,"History",history);
        } else {
          status.textContent = outcome.san + " missed · Try again";
          pending = false;
        }
      } else {
        window.dispatchEvent(new Event("puzzleSolved125"));
        window.academySound?.play("correct");
        if (run) void advance(run);
        else {
          status.textContent = "Solved · " + outcome.san;
          analyze(actions,entry);
        }
      }
    }
    function draw() {
      grid.replaceChildren();
      const moves = selected ? game.moves({square:selected,verbose:true}) : [];
      const last = game.history({verbose:true}).at(-1);
      for (let i=0; i<64; ++i) {
        const index = black ? 63-i : i;
        const sq = "abcdefgh"[index%8] + (8-(index>>3)), piece = game.get(sq);
        const targets = moves.filter(m => m.to === sq);
        const tile = button(grid,"",() => {
          if (!open() || id !== generation || pending || attempt.done) return;
          actions.replaceChildren();
          if (targets.length === 1) return move(targets[0]);
          if (targets.length > 1) {
            for (const choice of targets) button(actions,names[choice.promotion],() => move(choice));
            return;
          }
          selected = selected !== sq && piece?.color === game.turn() ? sq : "";
          draw();
          grid.querySelector('[data-square="' + sq + '"]').focus({preventScroll:true});
        });
        tile.dataset.square = sq;
        tile.className = ((i%8)+(i>>3))%2 ? "dark" : "light";
        tile.setAttribute("aria-label",sq + (piece ? " " + side(piece.color) + " " + names[piece.type] : ""));
        if (selected === sq) tile.classList.add("selected");
        if (targets.length) tile.classList.add("target");
        if (last?.from === sq || last?.to === sq) tile.classList.add("moved");
        if (piece) tile.append(window.academyPiece("kqrbnp".indexOf(piece.type)+(piece.color==="b"?6:0)));
        if (i%8 === 0) tile.dataset.rank = sq[1];
        if (i >= 56) tile.dataset.file = sq[0];
      }
    }
    draw();
  }
  async function advance(run) {
    const validRun = () => open() && run === activeRun;
    if (!validRun()) return;
    let p = run.pick();
    if (!p) {
      page("Puzzle Survival");
      add(body,"p","Loading more positions…");
      run.flow.catalog = (await catalog97()).sets;
      if (!validRun()) return;
      const pack = run.flow.pack({target:run.target});
      if (pack) {
        const rows = await loadExtra97(pack.name);
        if (!validRun()) return;
        if (rows.length === pack.count) {
          run.flow.add(rows,pack.name);
          return advance(run);
        }
      } else if (run.flow.catalog.length) {
        run.flow.reset({});
        p = run.pick();
      }
      if (!p) {
        body.replaceChildren();
        add(body,"p","No more available positions. Reconnect to continue.");
        button(body,"Try again",() => advance(run));
        return;
      }
    }
    board(p,run);
  }
  async function start() {
    page("Puzzle Survival");
    exit.textContent = "End run";
    try {
      const rows = await puzzles();
      if (open()) await advance(activeRun = new Survival99(rows,archive,current()));
    } catch {
      if (open()) add(body,"p","Couldn’t load puzzles. Reconnect and try again.");
    }
  }
  closeDialog = close;
  dialog.onclose = close;
  dialog.showModal();
  if (survival) void start();
  else history();
}

export function mountPuzzles99(current) {
  window.puzzleStats99 = () => {
    const {best,total} = new PuzzleArchive99(profile()).snapshot();
    return {streak:activeRun?.streak || 0,best,total};
  };
  if (!document.body) return;
  const panel = add((globalThis.academyViews ?? document).getElementById("flow97"),"div","","phTools99");
  button(panel,"Puzzle history",() => open99(false,current),"puzzleLog99");
  button(panel,"Puzzle Survival",() => open99(true,current),"survival99");
  const detail = add(panel,"small");
  refresh = () => {
    const {best} = window.puzzleStats99();
    detail.textContent = best ? "Survival best · " + best + " on this device" : "Survival · One mistake ends the run";
  };
  refresh();
  for (const event of ["identityChanged","liveStart","visit","pagehide"]) {
    window.addEventListener(event,() => { closeDialog?.(); refresh(); });
  }
}
