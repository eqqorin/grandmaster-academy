"""Recreate the two tactical failures and count king approach opportunities."""
import sys
import json
from contextlib import ExitStack
from pathlib import Path

import chess.engine
import chess.pgn

E = Path('engine-core/experiments').resolve()
sys.path.insert(0, str(E/'threats'))
from deepen import configure, digest, search


def opportunity(b):
    side = b.turn
    king = b.king(side)
    foe = b.king(not side)
    if not b.pieces(chess.QUEEN, side) or chess.square_distance(king, foe) > 3:
        return []
    return [b.san(m) for m in b.legal_moves if m.from_square == king and not b.is_castling(m)
            and chess.square_distance(m.to_square, foe) <= 2]


def measure(paths):
    pg = E/'repetitions/visit-external.pgn'
    meta = json.loads((pg.parent/'matches.json').read_text())['visit-external']
    if digest(pg) != meta['pgn_sha256']:
        raise ValueError('Changed game file')
    tests = {(78, 80), (79, 73)}
    report, selected = [], []
    with ExitStack() as stack, pg.open() as f:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()), timeout=90))
                   for p in paths]
        for p in engines:
            configure(p)
        while g := chess.pgn.read_game(f):
            number = int(g.headers['Round'])
            side = g.headers['White'].startswith('gma-engine-')
            b = g.board()
            for i, m in enumerate(g.mainline_moves(), 1):
                if i > 16:
                    moves = opportunity(b)
                    if moves:
                        selected.append(dict(round=number, trial_white=side, ply=i,
                                             trial_turn=b.turn == side, fen=b.fen(), choices=moves,
                                             played=b.san(m)))
                    if b.turn == side and (number, i) in tests:
                        tests.remove((number, i))
                        limits = (30912, 150000, 600000) if number == 78 else (150000, 222272, 600000)
                        answers = {n:[search(p, b, n) for p in engines] for n in limits}
                        report.append(dict(round=number, ply=i, fen=b.fen(), played=b.san(m), answers=answers))
                b.push(m)
    if tests or len(paths) not in (1, 4) or len(set(map(digest, paths))) != len(paths):
        raise ValueError('Incomplete screen')
    return dict(source=digest(pg), builds=list(map(digest, paths)), diagnostic=report, positions=selected)


if __name__ == '__main__':
    print(json.dumps(measure(list(map(Path, sys.argv[1:]))), indent=2))
