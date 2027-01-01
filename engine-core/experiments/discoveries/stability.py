"""Post-hoc budget sensitivity for every first-move change in the fresh sample."""
from contextlib import ExitStack
from pathlib import Path
import json
import sys

import chess.engine
from games import HERE, digest, history
from audit import signature


def benchmark(paths):
    fresh = json.loads((HERE / 'fresh.json').read_text())
    if list(map(digest, paths)) != fresh['sha256'][:2]:
        raise ValueError('Build mismatch')
    cases = []
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve())))
                   for p in paths]
        for i, row in enumerate(fresh['groups']['discoveries']):
            if row['prior']['move'] == row['trial']['move']:
                continue
            b = history(row, 'moves')
            budgets = {}
            for n in (10_000, 20_000, 50_000, 100_000):
                choices = [b.san(signature(e, b, n)[0]) for e in engines]
                if n == 20_000 and choices != [row['prior']['san'], row['trial']['san']]:
                    raise ValueError('Original comparison did not reproduce')
                budgets[n] = choices
            cases.append(dict(index=64+i, fen=b.fen(), choices=budgets))
    return dict(sha256=fresh['sha256'][:2], order=['prior', 'trial'], cases=cases)


if __name__ == '__main__':
    print(json.dumps(benchmark([Path(p) for p in sys.argv[1:3]]), indent=2))
