"""Retry the position before the immediate mate with the actual game history."""
from argparse import ArgumentParser
import json
from pathlib import Path
import sys

import chess.engine
import chess.pgn

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
from gauntlet import configure, digest


def before_mate(games):
    candidates = []
    with games.open() as stream:
        while game := chess.pgn.read_game(stream):
            if game.headers['Round'] == '66' and game.headers['Black'].startswith('gma-engine-'):
                candidates.append(game)
    game, = candidates
    b = game.end().board()
    if game.errors or not b.is_checkmate():
        raise ValueError('Missing checkmate')
    b.pop()
    move = b.pop()
    return b, b.san(move)


def replay(binary, b):
    rows = []
    with chess.engine.SimpleEngine.popen_uci(str(binary.resolve()), timeout=60) as e:
        configure(e)
        for budget in (1, 100, 500, 1000, 2000, 4000, 8000, 16000, 32000, 64000, 128000):
            r = e.analyse(b, chess.engine.Limit(nodes=budget), game=object())
            child = b.copy()
            move = r['pv'][0]
            if not b.is_legal(move) or not 0 <= r['nodes'] <= budget:
                raise ValueError('Invalid move or budget')
            child.push(move)
            mates = [child.san(m) for m in child.legal_moves if child.san(m).endswith('#')]
            rows.append(dict(limit=budget, nodes=r['nodes'], depth=r['depth'], pick=b.san(move),
                             opponent_mates=mates))
    return dict(sha256=digest(binary), trials=rows)


if __name__ == '__main__':
    p = ArgumentParser(description=__doc__)
    p.add_argument('binaries', nargs='+', type=Path)
    a = p.parse_args()
    games = Path(__file__).with_name('coord-external.pgn')
    b, played = before_mate(games)
    print(json.dumps(dict(source=digest(games), fen=b.fen(), played=played,
                          results=[replay(binary, b) for binary in a.binaries]), indent=2))
