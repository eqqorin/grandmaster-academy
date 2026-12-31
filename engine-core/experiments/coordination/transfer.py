"""Evaluate locked builds on new Black-to-move compositions with different material."""
from argparse import ArgumentParser
from contextlib import ExitStack
import json
from pathlib import Path
import random
import sys

import chess
import chess.engine

from check_quiet import forces, configure, digest


def positions(piece, seed, target=64):
    # No evaluations from a candidate participate in composition selection.
    rng = random.Random(seed)
    seen = set()
    results = []
    for attempt in range(1, 30001):
        pos = chess.Board(None)
        pos.turn = chess.BLACK
        wk = chess.square(0, rng.randrange(1, 7))
        bk = chess.square(2, rng.randrange(8))
        if chess.square_distance(bk, wk) > 3:
            continue
        major, knight, pawn = rng.sample(range(64), 3)
        if not 8 <= pawn < 56 or {wk, bk} & {major, knight, pawn}:
            continue
        for sq, kind in zip([wk, bk, major, knight, pawn], ['K', 'k', piece, 'n', 'P'], strict=True):
            pos.set_piece_at(sq, chess.Piece.from_symbol(kind))
        if pos.fen() in seen or not pos.is_valid() or pos.is_check():
            continue
        seen.add(pos.fen())
        answer = None
        for move in pos.legal_moves:
            n = forces(pos, move)
            if n == 0:
                continue
            if answer or n < 0 or pos.is_capture(move) or pos.gives_check(move):
                answer = None
                break
            answer = (move, n)
        if answer is not None:
            results.append((pos, *answer))
            if len(results) == target:
                return results, len(seen)
    raise ValueError("Too few examples")


def trial(binaries):
    sets = [('r', 618453), ('q', 260381)]
    budgets = [500, 4000]
    trials = []
    for piece, seed in sets:
        cases, tried = positions(piece, seed)
        print(piece, tried, len(cases), file=sys.stderr, flush=True)
        trials.append((piece, seed, cases, tried))
    reports = []
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()), timeout=90))
                   for p in binaries]
        for e in engines:
            configure(e)
        for piece, seed, cases, tried in trials:
            totals = [dict(key=[0, 0], mate=[0, 0]) for _ in engines]
            examples = []
            for b, key, n in cases:
                examples.append([b.fen(), key.uci(), n])
                for engine, stats in zip(engines, totals, strict=True):
                    for index, budget in enumerate(budgets):
                        r = engine.analyse(b, chess.engine.Limit(nodes=budget), game=object())
                        line = b.copy()
                        for m in r['pv']:
                            if not line.is_legal(m):
                                raise ValueError("Illegal variation")
                            line.push(m)
                        if not 0 < r['nodes'] <= budget:
                            raise ValueError('Wrong budget')
                        stats['key'][index] += r['pv'][0] == key
                        if r['score'].relative.mate() == 2:
                            if r['pv'][0] != key or len(r['pv']) != 3 or not line.is_checkmate():
                                raise ValueError("False mate")
                            stats['mate'][index] += 1
            reports.append(dict(slider=piece, seed=seed, screened=tried, unique=len(cases), totals=totals, cases=examples))
    return dict(binaries=[digest(p) for p in binaries], budgets=budgets, reports=reports)


if __name__ == '__main__':
    p = ArgumentParser(description=__doc__)
    p.add_argument('binary', type=Path, nargs='+')
    a = p.parse_args()
    print(json.dumps(trial(a.binary), indent=2))
