"""Test three decisions from the earlier single-view game at four node limits."""
import argparse
import json
from pathlib import Path
import sys

import chess
import chess.engine

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
from gauntlet import configure, digest


def probe(binaries):
    trace = json.loads((Path(__file__).resolve().parents[1] / 'forks/trace.json').read_text())
    results = []
    for name, path in zip(['quick', 'mono', 'centralrisk'], binaries, strict=True):
        with chess.engine.SimpleEngine.popen_uci(str(path.resolve()), timeout=90) as engine:
            configure(engine)
            for row in trace['decisions']:
                if row['ply'] not in (36, 38, 44):
                    continue
                b = chess.Board(row['fen'])
                results.append(dict(name=name, sha=digest(path), ply=row['ply'], fen=b.fen(), answers=[]))
                for k in (60000, 240000, 960000, 3840000):
                    r = engine.analyse(b, chess.engine.Limit(nodes=k), game=object())
                    if not r['pv'] or not 0 < r['nodes'] <= k:
                        raise ValueError('Invalid reply')
                    results[-1]['answers'].append(dict(
                        depth=r['depth'], score=r['score'].relative.score(mate_score=5000), nodes=r['nodes'],
                        pick=b.san(r['pv'][0]), line=b.variation_san(r['pv'][:6])))
    return results


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('binaries', type=Path, nargs=3, help='Control, single-view model, central king trial')
    a = p.parse_args()
    print(json.dumps(probe(a.binaries), indent=2))
