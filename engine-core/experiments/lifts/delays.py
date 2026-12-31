"""Recheck every flagged defense, including all moves delaying a forced mate."""
from pathlib import Path
import json
import sys

import chess.pgn
import chess.engine

from validate import check
from review_lifts import HERE, read, configure, digest, search


def cases():
    pgn = HERE/'lift-external.pgn'
    analysis = read(HERE/'tactics.json')
    if digest(pgn) != analysis['source']:
        raise ValueError('Game hash changed')
    with pgn.open() as f:
        for item in analysis['records']:
            game = chess.pgn.read_game(f)
            if not game or game.errors or int(game.headers['Round']) != item['round']:
                raise ValueError('PGN mismatch')
            moves = list(game.mainline_moves())
            for t in item['turns'] + item['escapes']:
                if not (t.get('safe') or t.get('tracked')):
                    continue
                b = game.board()
                for m in moves[:t['ply']-1]:
                    b.push(m)
                played = moves[t['ply']-1]
                if t.get('safe'):
                    options = [b.san(b.parse_uci(m)) for m in t['safe']]
                    valid = played.uci() == t['played']
                    limit = 2
                else:
                    options = [san for san,forced in t['byMove'] if not forced]
                    valid = b.fen() == t['fen'] and b.san(played) == t['actual']
                    limit = 3
                if not valid or b.turn != (item['side'] == 'w'):
                    raise ValueError('Position mismatch')
                yield b, dict(round=item['round'],ply=t['ply'],fen=b.fen(),limit=limit,
                              moves=[b.san(played),*options])
        if chess.pgn.read_game(f):
            raise ValueError('Unexamined game')


def evaluate(ref):
    m = read(HERE/'matches.json')['lift-external']
    if digest(ref) != m['hashes'][1]:
        raise ValueError('Reference binary')
    results = []
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=90) as sf:
        if configure(sf,True) != m['reference']:
            raise ValueError('Reference options')
        for b, item in cases():
            lines = [search(sf,b,160000,move) for move in item['moves']]
            results.append(dict(position=item,lines=lines))
    return dict(reference=digest(ref),source=m['pgn_sha256'],results=results)


def review(report):
    m = read(HERE/'matches.json')['lift-external']
    if [report['source'],report['reference']] != [m['pgn_sha256'],m['hashes'][1]]:
        raise ValueError('Input mismatch')
    for (b,item),row in zip(cases(),report['results'],strict=True):
        if item != row['position']:
            raise ValueError('Flag changed')
        for move,line in zip(item['moves'],row['lines'],strict=True):
            check(b,line,160000)
            if line['choice'] != move:
                raise ValueError('Forced move ignored')
    return report


if __name__ == '__main__':
    data = read(HERE/'delays.json') if sys.argv[1:] == ['--audit'] else evaluate(Path(sys.argv[1]))
    print(json.dumps(review(data),indent=2))
