// Round 79, all defenses. Check the strategy and rule out faster forced mates.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Chess} from '../../../assets/chess.mjs';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
const proof = JSON.parse(read('defense.json'));
const pgn = read('../repetitions/visit-external.pgn');
assert.equal(digest(pgn), proof.source);
const games = pgn.trim().split(/\n\s*\n(?=\[Event )/g)
    .filter(g => g.includes('[Round "79"]') && g.includes('[White "gma-engine-'));
assert.equal(games.length, 1);
const game = new Chess();
game.loadPgn(games[0]);
const board = new Chess();
for (const m of game.history().slice(0, 72)) board.move(m);
assert.equal(board.fen(), proof.fen);
assert.equal(board.fen().split(' ')[4], '0');
assert(!board.isGameOver());

const seen = new Set();
function play(m, f) {
    const before = board.fen();
    board.move(m);
    try { return f(); }
    finally { board.undo(); assert.equal(board.fen(), before); }
}

// A witness for Black. Examine every legal continuation by White.
function wins(budget) {
    assert(budget > 0 && board.turn() === 'b' && !board.isGameOver());
    const key = board.fen().split(' ').slice(0, 4).join(' ');
    const move = proof.choices[key];
    assert(move && board.moves({verbose:true}).some(m => m.lan === move));
    seen.add(key);
    return play(move, () => {
        if (board.isCheckmate()) return [1, 1];
        assert(!board.isGameOver());
        let branches = 0, longest = 0;
        for (const answer of board.moves()) {
            const [count, depth] = play(answer, () => wins(budget-1));
            branches += count;
            longest = Math.max(longest, depth);
        }
        assert(branches > 0);
        return [branches, longest + 1];
    });
}

// Separate exhaustive search for any shorter strategy. The game position
// immediately follows a capture. This search adds at most six plies after it,
// so neither a third occurrence nor a fifty-move draw is possible here.
// Use the repository's pinned move generator without the move-order hints.
function tryMove(m, f) {
    board._makeMove(m);
    try { return f(); }
    finally { board._undoMove(); }
}
function shorter(n) {
    if (n === 0) return false;
    return board._moves().some(m => tryMove(m, () => {
        if (n === 1 && !board.inCheck()) return false;
        const replies = board._moves();
        if (replies.length === 0) return board.inCheck();
        if (n === 1 || board.isInsufficientMaterial()) return false;
        return replies.every(r => tryMove(r, () => shorter(n-1)));
    }));
}
const answers = {};
for (const white of board.moves()) {
    play(white, () => {
        const [paths, moves] = wins(4);
        const before = board.fen();
        assert(!shorter(moves-1));
        assert.equal(board.fen(), before);
        answers[white] = {paths, moves};
    });
}
assert.equal(Object.keys(answers).length, 10);
assert.equal(seen.size, Object.keys(proof.choices).length);
assert.equal(board.fen(), proof.fen);
console.log(JSON.stringify({positions:seen.size, answers}, null, 2));
