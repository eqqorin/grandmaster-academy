// Offline node-limited comparison. Treat changes on old games as diagnostics.
import {Chess} from '../../../assets/chess.mjs';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import assert from 'node:assert/strict';

const digest = path => createHash('sha256').update(readFileSync(path)).digest('hex');
function engine(path) {
    const p = spawn(path, [], {stdio:['pipe','pipe','inherit']});
    const stream = createInterface({input:p.stdout})[Symbol.asyncIterator]();
    const send = s => p.stdin.write(s+'\n');
    async function until(prefix) {
        for (;;) {
            const {value, done} = await stream.next();
            assert(!done && !value.startsWith('info string'), value || 'UCI closed');
            if (value.startsWith(prefix)) return value;
        }
    }
    return {
        init:async () => {
            send('uci');
            await until('uciok');
            send('isready');
            await until('readyok');
        },
        search:async (pos, budget, b) => {
            send('ucinewgame\nposition '+pos+'\ngo nodes '+budget);
            const line = await until('info depth ');
            const m = /^info depth (\d+) score (cp|mate) (-?\d+) nodes (\d+) nps \d+ time \d+ pv (.+)$/.exec(line);
            assert(m, line);
            const pv = m[5].split(' ');
            assert.equal(await until('bestmove '), 'bestmove '+pv[0]);
            assert(+m[1] > 0 && +m[4] > 0 && +m[4] <= budget);
            const probe = new Chess(b.fen());
            for (const move of pv) assert.equal(probe.move(move).lan, move);
            return {move:pv[0], score:m[2]+m[3], nodes:+m[4], depth:+m[1]};
        },
        close:() => p.stdin.end('quit\n'),
    };
}

const [casesFile, ...paths] = process.argv.slice(2);
assert.equal(paths.length, 2);
assert.equal(digest(casesFile), 'b70f6c4d899624c10f06d4037c94c6932ca78cd5c406ff67b46399e33a6b59ae');
const entries = JSON.parse(readFileSync(casesFile, 'utf8'));
assert.equal(entries.length, 67);
const puzzles = new URL('../../../assets/problems.json', import.meta.url);
const ordinary = new Map();
for (const [id, fen, moves, , theme] of JSON.parse(readFileSync(puzzles,'utf8'))) {
    if (theme !== 'mateIn1' && !ordinary.has(fen)) ordinary.set(fen, [id, moves[0]]);
}
assert.equal(ordinary.size, 1279);
const engines = paths.map(engine);
const run = (pos,n,b) => Promise.all(engines.map(e => e.search(pos,n,b)));
const output = {binaries:paths.map(digest), puzzles:digest(puzzles), cases:digest(casesFile),
    history:[], ordinary:[]};
try {
    await Promise.all(engines.map(e => e.init()));
    const start = '7k/8/5KQ1/8/8/8/8/8 w - - 0 1';
    const probe = new Chess(start);
    const steps = ['g6f5','h8g8','f5g6','g8h8','g6f5','h8g8','f5g6'];
    output.cycle = [];
    for (const [i,m] of steps.entries()) {
        probe.move(m);
        if (i !== 2 && i !== 6) continue;
        const result = await run('fen '+start+' moves '+steps.slice(0,i+1).join(' '), 30000, probe);
        output.cycle.push(result);
        assert.equal(result[0].score, 'cp0');
        assert.equal(result[1].score, i === 2 ? 'mate-1' : 'cp0');
    }
    for (const nodes of [30000, 120000]) {
        const repeats = [0, 0], changed = [], nonzero = [0, 0];
        for (const [i, r] of entries.entries()) {
            const b = new Chess();
            for (const m of r.sequence.split(' ')) b.move(m);
            assert.equal(b.fen(), r.fen);
            const picks = await run('startpos moves '+r.sequence, nodes, b);
            picks.forEach(({move,score}, side) => {
                repeats[side] += Number(r.alternatives.includes(move));
                nonzero[side] += Number(r.alternatives.includes(move) && score !== 'cp0');
            });
            if (picks[0].move !== picks[1].move) changed.push([i, ...picks.map(p=>p.move)]);
        }
        output.history.push({nodes, repeats, nonzero, changed});
    }
    for (const nodes of [10000, 20000]) {
        const correct = [0,0], changed = [];
        for (const [fen,[id,answer]] of ordinary) {
            const b = new Chess(fen);
            const moves = (await run('fen '+fen, nodes, b)).map(p => p.move);
            assert.equal(b.move(answer).lan, answer);
            moves.forEach((m,k) => { correct[k] += Number(m===answer); });
            if (moves[0] !== moves[1] && moves.includes(answer)) changed.push([id, answer, ...moves]);
        }
        output.ordinary.push({nodes, correct, changed});
    }
    console.log('REPETITION-REPORT '+JSON.stringify(output));
} finally {
    for (const e of engines) e.close();
}
