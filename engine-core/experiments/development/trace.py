"""Find the exact completed depths where the two observed regressions arise."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys
import chess
import chess.engine
from review import HERE, digest


def trace(engine, b):
    decisions = []
    for depth in range(1, 15):
        result = engine.analyse(b, chess.engine.Limit(depth=depth, nodes=500_000), game=object())
        if result['depth'] != depth:
            break
        pv = result['pv']
        decisions.append(dict(depth=depth, nodes=result['nodes'], move=b.san(pv[0]),
                              score=result['score'].relative.score(mate_score=5000),
                              pv=b.variation_san(pv)))
    return decisions


if __name__ == '__main__':
    paths = [Path(p).resolve() for p in sys.argv[1:3]]
    hashes = list(map(digest,paths))
    records = []
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p), timeout=120))
                   for p in paths]
        for sample, index in [('original',1), ('openings',30)]:
            report = json.loads((HERE / (sample + '.json')).read_text())
            r = report['records'][index]
            if hashes != report['sha256'][:2]:
                raise ValueError('Engine hashes differ from the comparison')
            b = chess.Board()
            for move in r['history'].split():
                b.push_uci(move)
            if b.fen() != r['fen']:
                raise ValueError('Position mismatch')
            records.append(dict(fen=r['fen'], prior=trace(engines[0], b),
                                trial=trace(engines[1], b)))
    print(json.dumps(dict(sha256=hashes,records=records), indent=2))
