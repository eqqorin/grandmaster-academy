// The caller supplies the repository's pinned assets/chess.mjs implementation.
// Use its internal move API so the exhaustive search skips SAN formatting.
function ensure(ok, message) {
  if (!ok) throw new Error(message);
}

function uci(move) {
  const sq = n => 'abcdefgh'[n & 7] + (8 - (n >> 4));
  return sq(move.from) + sq(move.to) + (move.promotion ?? '');
}

function key(fen) {
  return fen.split(' ', 4).join(' ');
}

function record(history, fen) {
  const k = key(fen);
  history.set(k, (history.get(k) ?? 0) + 1);
}

function draw(b, history) {
  // A third occurrence takes at least eight reversible plies. No position
  // can recur within the three nonterminal plies of a hypothetical line.
  return b.isDrawByFiftyMoves() || b.isInsufficientMaterial() ||
    (b._halfMoves >= 8 && (history.get(key(b.fen())) ?? 0) >= 2);
}

function immediate(b, moves) {
  for (const move of moves) {
    b._makeMove(move);
    const mate = b.isCheckmate();
    b._undoMove();
    if (mate) return move;
  }
  return null;
}

function withinTwo(b, history) {
  const moves = b._moves();
  const mate = immediate(b, moves);
  if (mate) return {distance: 1, move: uci(mate)};
  for (const first of moves) {
    b._makeMove(first);
    const replies = draw(b, history) ? [] : b._moves();
    let forced = replies.length > 0;
    for (const reply of replies) {
      b._makeMove(reply);
      const win = !draw(b, history) && immediate(b, b._moves());
      b._undoMove();
      if (!win) {
        forced = false;
        break;
      }
    }
    b._undoMove();
    if (forced) return {distance: 2, move: uci(first), replies: replies.length};
  }
  return null;
}

function threatAfter(b, move, history) {
  b._makeMove(move);
  const result = draw(b, history) ? null : withinTwo(b, history);
  b._undoMove();
  return result;
}

function inspect(b, played, history) {
  const fen = b.fen();
  const moves = b._moves();
  const chosen = moves.find(m => uci(m) === played);
  ensure(chosen, 'Illegal played move ' + played);
  const opportunity = withinTwo(b, history);
  const threat = threatAfter(b, chosen, history);
  const safe = [];
  const delays = [];
  if (threat) {
    for (const move of moves) {
      if (move === chosen) continue;
      const other = threatAfter(b, move, history);
      if (!other) safe.push(uci(move));
      else if (other.distance > threat.distance) delays.push(uci(move));
    }
  }
  ensure(b.fen() === fen, 'Move stack did not restore the board');
  return {opportunity, threat, safe: safe.sort(), delays: delays.sort()};
}

function gameAudit(Chess, pgn, source, manifest) {
  const game = new Chess();
  game.loadPgn(pgn);
  const h = game.getHeaders();
  const side = h.White.startsWith('gma-engine-') ? 'w' : 'b';
  const crown = side === 'w' ? h.White : h.Black;
  const ref = side === 'w' ? h.Black : h.White;
  const tag = manifest[source];
  ensure(tag?.complete && tag.requested_ms === 150 && h.MoveTimeMs === '150' &&
    crown === tag.engines[0] + ' (' + tag.hashes[0].slice(0, 12) + ')' &&
    ref === tag.engines[1] + ' (' + tag.hashes[1].slice(0, 12) + ')' &&
    h.ReferenceSkill === '20' && h.ReferenceThreads === '1' &&
    h.ReferenceLimitStrength === 'false' && h.Ponder === 'false', 'Wrong engine or settings');
  ensure(game.isCheckmate() && game.turn() === side && h.Termination === 'checkmate' &&
    h.Result === (side === 'w' ? '0-1' : '1-0') && h.OpeningPlies === '16', 'Wrong result');
  const history = new Map();
  const observations = [];
  const moves = game.history({verbose: true});
  let turns = 0;
  for (let i = 0; i < moves.length; i++) {
    const {before, lan, color} = moves[i];
    record(history, before);
    if (i < 16 || color !== side) continue;
    turns++;
    const result = inspect(new Chess(before), lan, history);
    if (result.threat || result.opportunity) {
      observations.push({ply: i + 1, fen: before, played: lan, ...result});
    }
  }
  return {source, round: Number(h.Round), side, opening: moves.slice(0,16).map(m => m.lan).join(' '),
    turns, observations};
}

function summarize(games, manifest, used, names) {
  const expected = new Map();
  for (const name of names) {
    const m = manifest[name];
    for (let i = 0; i < m.opening_pairs; i++) {
      expected.set(name + '/' + (1 + i + m.offset), new Map());
    }
  }
  const report = {games: games.length, turns: 0, crownMateInOne: 0, crownMateInTwo: 0,
    allowedMateInOne: 0, allowedMateInTwo: 0, avoidableWithinTwo: 0,
    onlyDelay: 0, singleDefense: 0, overlapWithEarlierScreen: 0};
  const critical = [];
  for (const {source, round, side, turns, opening, observations} of games) {
    const colors = expected.get(source + '/' + round);
    ensure(colors && !colors.has(side), 'Duplicate game or unexpected opening');
    colors.set(side, opening);
    report.turns += turns;
    for (const row of observations) {
      if (row.opportunity) report[row.opportunity.distance === 1 ? 'crownMateInOne' : 'crownMateInTwo']++;
      if (row.threat) report[row.threat.distance === 1 ? 'allowedMateInOne' : 'allowedMateInTwo']++;
      if (row.safe.length) {
        report.avoidableWithinTwo++;
        if (row.safe.length === 1) report.singleDefense++;
      } else if (row.delays.length) report.onlyDelay++;
      if (row.safe.length || row.delays.length || row.opportunity) {
        const overlap = used.some(r => Number(r.round) === round && r.ply === row.ply && r.fen === row.fen);
        if (overlap) report.overlapWithEarlierScreen++;
        critical.push({source, round, side, ...row, overlap});
      }
    }
  }
  for (const colors of expected.values()) {
    ensure(colors.size === 2 && colors.get('w') === colors.get('b'), 'Missing or mismatched pair');
  }
  return {report, critical};
}

function crownOrder(a, b) {
  // Mirror engine-core/src/movegen.rs for a fresh first_legal call.
  const id = sq => (sq & 7) + (7 - (sq >> 4)) * 8;
  function rank(m) {
    if (m.piece === 'k' && Math.abs(m.to - m.from) === 2) return 200000 + (m.to < m.from ? 1 : 0);
    const kind = 'pnbrqk'.indexOf(m.piece);
    return (((kind * 64 + id(m.from)) * 64 + id(m.to)) * 4) + (m.promotion ? 'nbrq'.indexOf(m.promotion) : 0);
  }
  return rank(a) - rank(b);
}

function possibleCheck(m, king) {
  if (m.captured || m.promotion || m.piece === 'k') return true;
  const fromRank = Math.abs((king >> 4) - (m.from >> 4));
  const fromFile = Math.abs((king & 7) - (m.from & 7));
  // Vacating any square aligned with the king might uncover another piece.
  if (fromRank === 0 || fromFile === 0 || fromRank === fromFile) return true;
  const dr = (king >> 4) - (m.to >> 4);
  const df = Math.abs((king & 7) - (m.to & 7));
  if (m.piece === 'n') return Math.abs(dr) * df === 2;
  if (m.piece === 'p') return df === 1 && dr === (m.color === 'w' ? -1 : 1);
  return (m.piece !== 'b' && (dr === 0 || df === 0)) ||
    (m.piece !== 'r' && Math.abs(dr) === df);
}

// Scratch research only. One visit per root move made and per reply made.
// Only replace the first legal move after finding its refutation and
// proving an alternative survives all immediate checks.
function emergency(b, ordered, history, cap, filter) {
  let visits = 0;
  for (const root of ordered) {
    if (visits >= cap) break;
    visits++;
    b._makeMove(root);
    let safe = true;
    let exhausted = false;
    if (!draw(b, history)) {
      const king = b._kings[root.color];
      for (const reply of b._moves().sort(crownOrder)) {
        if (!filter(reply, king, b)) continue;
        if (visits >= cap) {
          exhausted = true;
          break;
        }
        visits++;
        b._makeMove(reply);
        const mate = b.isCheckmate();
        b._undoMove();
        if (mate) {
          safe = false;
          break;
        }
      }
    }
    b._undoMove();
    if (exhausted) break;
    if (safe) return {pick: root, visits, certified: true};
  }
  return {pick: ordered[0], visits, certified: false};
}

// Unfiltered referee. This work happens outside the candidate's visit limit.
function refuted(b, root, history) {
  b._makeMove(root);
  const loses = !draw(b, history) && !!immediate(b, b._moves());
  b._undoMove();
  return loses;
}

function guardAudit(Chess, collection, filter) {
  const totals = {games: 0, turns: 0, sameAsPlayed: 0, forced: 0, avoidable: 0};
  const stats = [8, 32, 128].map(cap => ({cap, corrected: 0, unresolved: 0, certified: 0, visits: 0}));
  const misses = [];
  for (const [source, pgn] of collection) {
    const game = new Chess();
    game.loadPgn(pgn);
    const h = game.getHeaders();
    const side = h.White.startsWith('gma-engine-') ? 'w' : 'b';
    ensure(h.OpeningPlies === '16' && game.isCheckmate() && game.turn() === side, 'Wrong input');
    const history = new Map();
    totals.games++;
    const moves = game.history({verbose: true});
    for (let i = 0; i < moves.length; i++) {
      const {before, lan, color} = moves[i];
      record(history, before);
      if (i < 16 || color !== side) continue;
      totals.turns++;
      const b = new Chess(before);
      const ordered = b._moves().sort(crownOrder);
      const first = ordered[0];
      if (uci(first) === lan) totals.sameAsPlayed++;
      const loses = refuted(b, first, history);
      const defense = loses ? ordered.find(m => !refuted(b, m, history)) : null;
      if (loses) totals[defense ? 'avoidable' : 'forced']++;
      for (const trial of stats) {
        const {pick, visits, certified} = emergency(b, ordered, history, trial.cap, filter);
        ensure(visits <= trial.cap && b.fen() === before, 'Budget or state error');
        if (certified) {
          ensure(!refuted(b, pick, history), 'False certificate');
          trial.certified++;
        }
        if (pick !== first) {
          ensure(certified && defense && pick === defense, 'Unjustified switch');
          trial.corrected++;
        } else if (defense) {
          trial.unresolved++;
          if (trial.cap === 128) misses.push({source, round: Number(h.Round), ply: i+1, fen: before,
            original: uci(first), defense: uci(defense)});
        }
        trial.visits += visits;
      }
    }
  }
  return {totals, stats, misses};
}

// Return an oriented step on a rank, file or diagonal in the 0x88 board.
function ray(king, target) {
  const dr = (target >> 4) - (king >> 4);
  const df = (target & 7) - (king & 7);
  if (dr && df && Math.abs(dr) !== Math.abs(df)) return 0;
  return 16 * Math.sign(dr) + Math.sign(df);
}

function matchesRay(piece, step) {
  return piece === 'q' ||
    (Math.abs(step) === 1 || Math.abs(step) === 16 ? piece === 'r' : piece === 'b');
}

function rayCheck(m, king, b) {
  // En passant, promotions and castles need their full post-move board.
  if (m.promotion || (m.flags & (8 | 32 | 64))) return true;
  const from = ray(king, m.from);
  if (from) {
    let sq = king + from;
    while (!(sq & 0x88) && !b._board[sq]) sq += from;
    if (sq === m.from) {
      sq += from;
      while (!(sq & 0x88) && !b._board[sq]) sq += from;
      const behind = b._board[sq];
      if (behind && behind.color === m.color && matchesRay(behind.type, from)) return true;
    }
  }
  if (m.piece === 'k') return false; // a legal king move cannot give direct check
  if (m.piece === 'n') return [14,18,31,33].includes(Math.abs(king - m.to));
  if (m.piece === 'p') return [15,17].includes((king - m.to) * (m.color === 'w' ? -1 : 1));
  const to = ray(king, m.to);
  if (!to || !matchesRay(m.piece, to)) return false;
  for (let sq = king + to; sq !== m.to; sq += to) {
    if (b._board[sq] && sq !== m.from) return false;
  }
  return true;
}

function verifyFilters(Chess, collection) {
  const totals = {turns: 0, roots: 0, replies: 0, checks: 0, mates: 0, broad: 0, rays: 0,
    enPassant: 0, castles: 0, promotions: 0};
  for (const [, pgn] of collection) {
    const game = new Chess();
    game.loadPgn(pgn);
    const side = game.getHeaders().White.startsWith('gma-engine-') ? 'w' : 'b';
    for (const {before, color} of game.history({verbose: true}).slice(16)) {
      if (side !== color) continue;
      const b = new Chess(before);
      totals.turns++;
      for (const move of b._moves()) {
        b._makeMove(move);
        const king = b._kings[color];
        totals.roots++;
        for (const reply of b._moves()) {
          const broad = possibleCheck(reply, king);
          const rays = rayCheck(reply, king, b);
          totals.broad += Number(broad);
          totals.rays += Number(rays);
          totals.replies++;
          if (reply.flags & 8) totals.enPassant++;
          if (reply.flags & (32 | 64)) totals.castles++;
          if (reply.promotion) totals.promotions++;
          b._makeMove(reply);
          if (b.isCheck()) {
            ensure(broad && rays, 'Missed check ' + before + ' ' + uci(move) + ' ' + uci(reply));
            totals.checks++;
            if (b.isCheckmate()) totals.mates++;
          }
          b._undoMove();
        }
        b._undoMove();
      }
      ensure(b.fen() === before, 'Unbalanced verification traversal');
    }
  }
  return totals;
}

function selfTest(Chess) {
  const start = new Chess();
  ensure(start.perft(3) === 8902, 'Start perft failed');
  const kiwi = new Chess('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
  ensure(kiwi.perft(3) === 97862, 'Kiwipete perft failed');
  const mate = new Chess('2k5/8/K3P3/4pQ2/8/8/8/8 w - - 0 1');
  const win = withinTwo(mate, new Map());
  ensure(win?.move === 'a6b6' && win.distance === 2, 'Missed shortest mate');
  const under = new Chess('k7/8/K7/3P4/8/8/2pQ4/8 w - - 0 1');
  const promotion = withinTwo(under, new Map());
  ensure(promotion?.move === 'd2b4' && promotion.replies === 4, 'Missing a promotion defense');
  const late = new Chess('2k5/8/K3P3/4pQ2/8/8/8/8 w - - 99 1');
  ensure(!withinTwo(late, new Map()), 'Ignored a fifty-move draw');
  const stale = new Chess('k7/8/1QK5/8/8/8/8/8 b - - 0 1');
  ensure(stale.isStalemate() && !withinTwo(stale, new Map()), 'Stalemate');
  const repetition = new Map();
  for (const m of ['g1f3','g8f6','f3g1','f6g8','g1f3','g8f6','f3g1','f6g8']) {
    record(repetition, start.fen());
    start.move(m);
  }
  ensure(draw(start, repetition), 'Ignored a third occurrence');
  for (const [fen, root, reply] of [
    ['4k3/8/8/8/4p3/8/3P4/4K3 w - - 0 1', 'd2d4', 'e4d3'],
    ['4k2r/8/8/8/8/8/7P/5K2 w k - 0 1', 'h2h3', 'e8g8'],
    ['4k3/8/8/8/8/8/1p5P/4K3 w - - 0 1', 'h2h3', 'b2b1n'],
    ['4r2k/8/8/4n3/8/8/6P1/4K3 w - - 0 1', 'g2g3', 'e5c6']
  ]) {
    const b = new Chess(fen);
    b.move(root);
    const m = b._moves().find(m => uci(m) === reply);
    ensure(m && rayCheck(m, b._kings.w, b), 'Missed special case ' + reply);
  }
  const danger = new Chess('r1b2rk1/pp3ppp/2nbp3/6q1/3PQ3/1P1B2P1/PB1N1PKP/R4R2 b - - 1 17');
  const moves = danger._moves().sort(crownOrder);
  const cold = emergency(danger, moves, new Map(), 0, rayCheck);
  const guarded = emergency(danger, moves, new Map(), 128, rayCheck);
  ensure(!cold.certified && cold.visits === 0 && uci(cold.pick) === 'e6e5', 'Zero visits');
  ensure(guarded.certified && uci(guarded.pick) === 'f7f5' && guarded.visits === 12, 'Round 66');
}

function study(Chess, loadText, checkFile) {
  selfTest(Chess);
  const json = path => JSON.parse(loadText(path));
  const papers = ['coordination', 'forks', 'center'];
  const catalog = Object.fromEntries(papers.map(p => [p, json(p + '/matches.json')]));
  const manifest = Object.assign({}, ...Object.values(catalog));
  const earlier = json('coordination/failures.json').decisions;
  const seen = new Set();
  const output = {};
  for (const [group, items] of [
    ['recent', [['coordination','coord'], ['coordination','proof'], ['coordination','shorter']]],
    ['earlier', [['center','centralrisk'], ['forks','ordering'], ['forks','frontier']]]
  ]) {
    const collection = [];
    const names = [];
    const digests = {};
    for (const [folder, trial] of items) {
      const name = trial + '-external';
      names.push(name);
      const source = folder + '/' + name + '.pgn';
      const expected = catalog[folder][name];
      const file = loadText(source);
      checkFile(file, expected.pgn_sha256);
      digests[source] = expected.pgn_sha256;
      const parts = file.trim().split(/\n\s*\n(?=\[Event )/g);
      ensure(parts.length === expected.opening_pairs * 2, 'Wrong game count');
      for (const pgn of parts) collection.push([name, pgn]);
    }
    const games = collection.map(([name, pgn]) => gameAudit(Chess, pgn, name, manifest));
    for (const g of games) {
      if (g.side === 'w') {
        ensure(!seen.has(g.opening), 'Duplicate opening');
        seen.add(g.opening);
      }
    }
    const actual = summarize(games, manifest, group === 'recent' ? earlier : [], names);
    const checked = verifyFilters(Chess, collection);
    const broad = guardAudit(Chess, collection, possibleCheck);
    const refined = guardAudit(Chess, collection, rayCheck);
    const proposals = replayProposals(Chess, collection);
    ensure(actual.report.turns === checked.turns && actual.report.turns === refined.totals.turns &&
      JSON.stringify(broad.totals) === JSON.stringify(refined.totals), 'Mismatched input sets');
    if (group === 'recent') {
      const t = refined.totals;
      ensure(t.turns === 1897 && t.sameAsPlayed === 255 && t.forced === 43 && t.avoidable === 59,
        'First legal move order disagrees with the earlier native one-node aggregate');
    }
    output[group] = {digests, actual, checked, broad, refined, proposals};
  }
  return output;
}

// A second pass on a proposed move. Replay only checking starts and test
// every legal evasion. A quiet first move can still threaten mate in two.
function afterChecks(b, proposed, ordered, history, cap) {
  let visits = 0;
  const fallback = {pick: proposed, cleared: false};
  for (const root of [proposed, ...ordered.filter(m => m !== proposed)]) {
    if (visits === cap) break;
    visits++;
    b._makeMove(root);
    let refuted = false;
    let stopped = false;
    if (!draw(b, history)) {
      for (const check of b._moves().sort(crownOrder)) {
        if (!rayCheck(check, b._kings[root.color], b)) continue;
        if (visits === cap) {
          stopped = true;
          break;
        }
        visits++;
        b._makeMove(check);
        if (b.isCheck()) {
          const evasions = b._moves().sort(crownOrder);
          refuted = evasions.length === 0 || !draw(b, history);
          for (const evasion of evasions) {
            if (!refuted) break;
            if (visits === cap) {
              stopped = true;
              break;
            }
            visits++;
            b._makeMove(evasion);
            let mated = false;
            if (!draw(b, history)) {
              for (const finish of b._moves().sort(crownOrder)) {
                if (!rayCheck(finish, b._kings[root.color], b)) continue;
                if (visits === cap) {
                  stopped = true;
                  break;
                }
                visits++;
                b._makeMove(finish);
                mated = b.isCheckmate();
                b._undoMove();
                if (mated) break;
              }
            }
            b._undoMove();
            if (stopped) break;
            if (!mated) refuted = false;
          }
        }
        b._undoMove();
        if (stopped || refuted) break;
      }
    }
    b._undoMove();
    if (stopped) break;
    if (!refuted) return {pick: root, visits, cleared: true};
  }
  return {...fallback, visits};
}

// Run on the recorded moves, keeping their original game histories.
// No recorded answer, evaluation, subsequent move or game result enters the selector.
function replayProposals(Chess, collection) {
  const totals = {turns: 0, firstChanged: 0, secondChanged: 0, secondIncomplete: 0,
    firstVisits: 0, secondVisits: 0, highestVisits: 0};
  const changes = [];
  for (const [source, pgn] of collection) {
    const game = new Chess();
    game.loadPgn(pgn);
    const h = game.getHeaders();
    const side = h.White.startsWith('gma-engine-') ? 'w' : 'b';
    const history = new Map();
    const moves = game.history({verbose: true});
    for (let i = 0; i < moves.length; i++) {
      const {before, lan, color} = moves[i];
      record(history, before);
      if (i < 16 || side !== color) continue;
      const b = new Chess(before);
      const ordered = b._moves().sort(crownOrder);
      const played = ordered.find(m => uci(m) === lan);
      ensure(played, 'Missing proposed move');
      const first = emergency(b, [played, ...ordered.filter(m => m !== played)], history, 128, rayCheck);
      const next = afterChecks(b, first.pick, ordered, history, 128);
      ensure(first.visits <= 128 && next.visits <= 128 && b.fen() === before, 'Budget or stack error');
      totals.turns++;
      totals.firstChanged += Number(first.pick !== played);
      totals.secondChanged += Number(next.pick !== first.pick);
      totals.firstVisits += first.visits;
      totals.secondVisits += next.visits;
      totals.highestVisits = Math.max(totals.highestVisits, first.visits + next.visits);
      if (!next.cleared) totals.secondIncomplete++;
      if (next.pick !== played || first.pick !== played) {
        const beforeThreat = threatAfter(b, played, history);
        const afterThreat = threatAfter(b, next.pick, history);
        ensure(beforeThreat && (!afterThreat || afterThreat.distance >= beforeThreat.distance),
          'Unjustified or harmful switch within two moves');
        changes.push({source, round: Number(h.Round), ply: i+1, fen: before, played: lan,
          first: uci(first.pick), second: uci(next.pick), visits: [first.visits, next.visits],
          beforeThreat, afterThreat});
      }
    }
  }
  return {totals, changes};
}

export {study, gameAudit, summarize, replayProposals};
