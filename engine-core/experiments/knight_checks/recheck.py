"""Replay the largest confirmed concession in each game on a cold table."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine
from evaluate import HERE, configure, result, digest


def run(paths):
    games = json.loads((HERE / 'repeat.json').read_text())
    review = json.loads((HERE / 'review.json').read_text())
    hashes = [digest(p) for p in paths]
    if hashes != games['sha256'][:2] or games['sha256'] != review['sha256']:
        raise ValueError('Unexpected engines')
    records = []
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p), timeout=120))
                   for p in paths]
        for e in engines:
            configure(e)
        for row in review['games']:
            if not row['checks']:
                continue
            check = max(row['checks'], key=lambda r: r['recheck']['loss'])
            if check['recheck']['loss'] < 50:
                continue
            game = games['games'][row['game'] - 1]
            prefix = game['moves'].split()[:check['ply']-1]
            b = chess.Board()
            for token in prefix:
                b.push_uci(token)
            if b.fen() != check['fen']:
                raise ValueError('Unexpected history')
            steps = []
            for n in sorted({10000, 50000, check['nodes'], 100000, 200000, 500000, 1000000}):
                a, c = [result(e, b, n) for e in engines]
                steps.append(dict(nodes=n, default=a, trial=c))
                print(row['game'], check['played'], check['best'], n, a['san'], c['san'], flush=True)
            records.append(dict(game=row['game'], ply=check['ply'], original=check['nodes'],
                                fen=b.fen(), moves=' '.join(prefix), steps=steps))
    return dict(sha256=hashes, records=records)


if __name__ == '__main__':
    data = run([Path(p).resolve() for p in sys.argv[1:]])
    (HERE / 'recheck.json').write_text(json.dumps(data, indent=2) + '\n')
