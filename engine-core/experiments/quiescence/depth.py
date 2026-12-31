"""Test additional search on the largest forced-move gaps in the new games."""
from contextlib import ExitStack
import json
import sys
from pathlib import Path

import chess.pgn
import chess.engine

from review import ROOT, configure, digest, search


def study(folder, reference):
    report = json.loads((folder/'horizon-review.json').read_text())
    pgn = ROOT / report['match']
    paths = [folder/'clean-uci', folder/'trial-uci']
    if (digest(reference) != report['reference'] or digest(pgn) != report['pgn']
            or [digest(p) for p in paths] != report['builds']):
        raise ValueError('Unexpected search inputs')
    cases = [r for r in report['cases'] if r['suggested_gain'] >= 300]
    results = []
    with ExitStack() as stack:
        players = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()), timeout=90))
                   for p in [*paths, reference]]
        for p in players[:2]:
            configure(p)
        configure(players[-1], True)
        with pgn.open() as stream:
            while game := chess.pgn.read_game(stream):
                if game.errors:
                    raise ValueError('Invalid record')
                b = game.board()
                for ply, m in enumerate(game.mainline_moves(), 1):
                    for row in cases:
                        if (game.headers['Round'], ply, b.fen()) != (row['round'], row['ply'], row['fen']):
                            continue
                        if b.san(m) != row['played']:
                            raise ValueError('Played move differs')
                        deeper = [[search(p, b, n) for p in players[:2]] for n in (480000, 1920000)]
                        names = dict.fromkeys([row['played'], row['suggested'],
                                               *(r['choice'] for pair in deeper for r in pair)])
                        forced = {move:search(players[-1], b, 2000000, move) for move in names}
                        results.append(dict(round=row['round'], ply=ply, fen=b.fen(), played=b.san(m),
                                            suggested=row['suggested'], comparisons=deeper, forced=forced))
                    b.push(m)
    if len(cases) != len(results):
        raise ValueError('Missed case')
    return dict(builds=report['builds'], teacher=report['reference'], pgn=digest(pgn), cases=results)


if __name__ == '__main__':
    print(json.dumps(study(*map(Path, sys.argv[1:])), indent=2))
