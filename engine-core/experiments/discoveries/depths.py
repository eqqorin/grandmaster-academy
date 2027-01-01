"""Compare complete iterations on the opening example, including its actual history."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine
from games import HERE, digest, history


def search(engine, b, depth):
    info = engine.analyse(b, chess.engine.Limit(depth=depth, nodes=500_000), game=object())
    if info['depth'] != depth:
        raise ValueError('Depth was interrupted')
    pv = info['pv']
    return dict(nodes=info['nodes'], score=info['score'].relative.score(mate_score=5000),
                san=b.san(pv[0]), line=b.variation_san(pv))


if __name__ == '__main__':
    paths = [Path(arg).resolve() for arg in sys.argv[1:3]]
    source = json.loads((HERE.parent / 'development/original.json').read_text())
    row = next(r for r in source['records'] if r['index'] == 1 and r['plies'] == 22)
    board = history(row, 'history')
    results = []
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p))) for p in paths]
        for depth in range(1, 10):
            before, after = [search(e, board, depth) for e in engines]
            results.append(dict(depth=depth, prior=before, trial=after))
    print(json.dumps(dict(sha256=list(map(digest, paths)), fen=board.fen(), rows=results), indent=2))
