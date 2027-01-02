import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Chess} from '../../../assets/chess.mjs';

const read = (dir, file) => readFileSync(new URL('../'+dir+'/'+file, import.meta.url), 'utf8');
const digest = s => createHash('sha256').update(s).digest('hex');
// Analyze played moves and immediate alternatives without a search engine.
const batches = [
    ['threats', 'protected'], ['passers', 'passers'], ['quiescence', 'horizon'],
    ['continuation', 'context'], ['continuation/second', 'return'],
    ['continuation/combined', 'both'], ['races', 'race'], ['scouts', 'scout'],
];
const square = i => 'abcdefgh'[i & 7] + (8 - (i >> 4));
const uci = m => square(m.from) + square(m.to) + (m.promotion || '');
const key = b => b.fen().split(' ').slice(0, 4).join(' ');
const stats = [0, 1].map(() => ({turns:0, canRepeat:0, repeated:0, forced:0, canClaim:0, claimed:0}));
const logs = {};
const examples = [];
let games = 0;
for (const [dir, name] of batches) {
    const tag = name + '-external';
    const manifest = JSON.parse(read(dir, 'matches.json'))[tag];
    const log = read(dir, tag + '.jsonl');
    const [header, ...pairs] = log.trim().split('\n').map(s => JSON.parse(s));
    const end = pairs.pop();
    assert(manifest.complete && end.complete && header.full_reference && header.ms === 150);
    assert.equal(manifest.log_sha256, digest(log));
    assert.equal(pairs.length, manifest.opening_pairs);
    assert.equal(manifest.reference.name, 'Stockfish 19');
    assert.equal(manifest.reference.settings.Threads, 1);
    assert.equal(manifest.reference.settings['Skill Level'], 20);
    assert.equal(manifest.reference.settings.UCI_LimitStrength, false);
    assert.equal(manifest.reference.ponder, false);
    logs[dir] = manifest.log_sha256;
    for (const pair of pairs) {
        assert.equal(pair.games.map(g => g.white).sort().join(''), '01');
        for (const g of pair.games) {
            ++games;
            const b = new Chess();
            const seen = new Map([[key(b), 1]]);
            const add = () => {
                const k = key(b);
                seen.set(k, (seen.get(k) || 0) + 1);
            };
            const opening = pair.opening.split(' ');
            assert.equal(opening.length, 16);
            for (const m of opening) {
                assert.equal(b.move(m).lan, m);
                add();
            }
            const moves = g.moves.split(' ');
            assert.equal(moves.length, g.search.length);
            for (const [i, played] of moves.entries()) {
                const side = g.white ^ (i & 1);
                const s = stats[side];
                ++s.turns;
                const fen = b.fen();
                const legal = b._moves();
                const alternatives = [];
                const claims = [];
                if (Number(fen.split(' ')[4]) >= 3) {
                    for (const m of legal) {
                        if (m.piece === 'p' || m.captured) continue;
                        b._makeMove(m);
                        const count = seen.get(key(b)) || 0;
                        b._undoMove();
                        if (count === 1) alternatives.push(uci(m));
                        if (count >= 2) claims.push(uci(m));
                    }
                    assert.equal(b.fen(), fen);
                }
                if (alternatives.length) {
                    ++s.canRepeat;
                    if (alternatives.includes(played)) ++s.repeated;
                    if (legal.length === alternatives.length) ++s.forced;
                    examples.push({dir, round:pair.index + 1, white:g.white, ply:17 + i,
                        side, fen, played, alternatives, legal:legal.length, work:g.search[i]});
                }
                if (claims.length) ++s.canClaim;
                if (claims.includes(played)) ++s.claimed;
                assert.equal(b.move(played).lan, played);
                add();
            }
            if (g.termination === 'THREEFOLD_REPETITION') {
                assert(b.isThreefoldRepetition());
                assert.equal(g.score, 0.5);
            } else {
                assert.equal(g.termination, 'CHECKMATE');
                assert(b.isCheckmate());
                assert.equal(b.turn(), g.white === 0 ? 'w' : 'b');
                assert.equal(g.score, 0);
            }
        }
    }
}
assert.equal(games, 140);

const selected = examples.filter(r => r.side === 0 && r.alternatives.includes(r.played) &&
    r.legal > r.alternatives.length);
const ids = new Set(selected.map(r => [r.dir, r.round, r.white].join('/')));
const cycle = new Chess('7k/8/5KQ1/8/8/8/8/8 w - - 0 1');
for (let i = 0; i < 2; i++) {
    for (const m of ['Qf5', 'Kg8', 'Qg6+', 'Kh8']) assert.equal(cycle.move(m).san, m);
    assert.equal(cycle.isThreefoldRepetition(), i === 1);
    if (!i) {
        assert(!cycle.isGameOver());
        assert.equal(cycle.moves().filter(m => m.endsWith('#')).join(','), 'Qg7#');
        cycle.move('Qg7#');
        assert(cycle.isCheckmate());
        cycle.undo();
    }
}
const summary = {games, logs, crownforge:stats[0], reference:stats[1],
    discretionary:selected.length, affectedGames:ids.size,
    earliestPly:Math.min(...selected.map(r => r.ply))};
assert.equal(selected.length, 67);

if (process.argv[2] === '--cases') {
    for (const row of selected) {
        const tag = batches.find(([dir]) => row.dir === dir)[1] + '-external.jsonl';
        const pair = read(row.dir, tag).trim().split('\n').map(s => JSON.parse(s))
            .find(p => p.index === row.round - 1);
        const game = pair.games.find(g => g.white === row.white);
        const sequence = (pair.opening + ' ' + game.moves).split(' ').slice(0, row.ply - 1);
        row.sequence = sequence.join(' ');
    }
    console.log(JSON.stringify(selected));
} else {
    assert(!process.argv[2]);
    console.log(JSON.stringify(summary, null, 2));
}
