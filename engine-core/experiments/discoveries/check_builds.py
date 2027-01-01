"""Compare rebuilt native engines to the recorded choices after adding the feature flag."""
from contextlib import ExitStack
from pathlib import Path
import json
import sys

import chess.engine
from games import HERE, digest, history, samples
from audit import signature


def verify(paths):
    report = json.loads((HERE / 'review.json').read_text())
    count = 0
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve())))
                   for p in paths]
        for row in samples(report['sha256']):
            b = history(row, 'moves')
            for label, e in zip(('prior', 'trial'), engines):
                move, score, _, _, _ = signature(e, b, 20_000)
                if move.uci() != row[label]['move'] or str(score.relative) != row[label]['score']:
                    raise ValueError((label, row['fen'], 'move or score changed'))
                count += 1
        b = history(report['example'], 'moves')
        for step in report['example']['trials']:
            for label, e in zip(('prior', 'trial'), engines):
                move, score, nodes, depth, pv = signature(e, b, step['budget'])
                actual = dict(san=b.san(move), move=move.uci(), cp=score.relative.score(mate_score=5000),
                              nodes=nodes, depth=depth, line=b.variation_san(pv))
                if actual != step[label]:
                    raise ValueError((label, step['budget'], 'training result changed'))
                count += 1
    return dict(original=report['sha256'][:2], rebuilt=list(map(digest, paths)), checks=count)


if __name__ == '__main__':
    print(json.dumps(verify([Path(sys.argv[1]), Path(sys.argv[2])]), indent=2))
