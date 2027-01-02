"""Measure work to reach the same depth on archived positions. Alternate first engine."""
from contextlib import ExitStack
from hashlib import sha256
import json
from pathlib import Path
from statistics import median
import sys
from time import perf_counter_ns

import chess.engine
import chess.pgn

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parents[1] / 'scripts'))
from gauntlet import configure, digest


def positions():
    previous = ROOT.parent / 'passers'
    file = previous / 'passers-external.pgn'
    expected = json.loads((previous / 'matches.json').read_text())['passers-external']
    if digest(file) != expected['pgn_sha256']:
        raise ValueError('Changed PGN')
    turns = 0
    seen = {}
    with file.open() as source:
        while game := chess.pgn.read_game(source):
            if game.errors:
                raise ValueError('Invalid archived game')
            side = game.headers['White'].startswith('gma-engine-')
            board = game.board()
            for move in game.mainline_moves():
                if board.ply() >= 16 and board.turn == side:
                    turns += 1
                    key = ' '.join(board.fen().split()[:4])
                    seen.setdefault(key, board.copy())
                board.push(move)
    if turns != expected['turns'][0] or len(seen) < 128:
        raise ValueError('Wrong size')
    keys = sorted(seen, key=lambda k: sha256(k.encode()).digest())[:128]
    return [seen[k] for k in keys]


def analyze(p, board):
    start = perf_counter_ns()
    info = p.analyse(board, chess.engine.Limit(depth=6), game=object())
    elapsed = perf_counter_ns() - start
    if not info['pv'] or info['nodes'] < 1 or not (info['depth'] == 6 or info['score'].is_mate()):
        raise ValueError(f'Incomplete search at {board.fen()}')
    board.variation_san(info['pv'])
    data = dict(depth=info['depth'], score=str(info['score'].relative), pv=[m.uci() for m in info['pv']])
    return data, info['nodes'], elapsed


def run(paths):
    inputs = positions()
    hashes = [digest(p) for p in paths]
    if len(set(hashes)) != 2:
        raise ValueError('Repeated binary')
    rows = []
    with ExitStack() as stack:
        players = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()), timeout=90))
                   for p in paths]
        for p in players:
            configure(p)
        for i, board in enumerate(inputs):
            results = [None, None]
            for side in (i%2, 1-i%2):
                results[side] = analyze(players[side], board)
            (a, na, ta), (b, nb, tb) = results
            if a != b or nb > na:
                raise ValueError((i, board.fen(), results))
            rows.append(dict(fen=board.fen(), **a, nodes=[na, nb], ns=[ta, tb]))
    def pair(field):
        return [sum(r[field][i] for r in rows) for i in range(2)]
    def ratio(field):
        return round(median(r[field][0]/r[field][1] for r in rows), 5)
    return dict(engines=hashes, positions=len(rows), nodes=pair('nodes'), ns=pair('ns'),
                median_default_over_trial_nodes=ratio('nodes'), median_default_over_trial_time=ratio('ns'),
                reduced=sum(r['nodes'][0]>r['nodes'][1] for r in rows), rows=rows)


if __name__ == '__main__':
    print(json.dumps(run(list(map(Path, sys.argv[1:]))), indent=2))
