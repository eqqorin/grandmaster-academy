"""Measure whether deeper search or a new root can detect the castling resource."""
import argparse
import json
from pathlib import Path
import sys

import chess
import chess.engine

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
from gauntlet import configure, digest


def run(binary, case):
    b = chess.Board(case['fen'])
    answers = []
    with chess.engine.SimpleEngine.popen_uci(str(binary.resolve()), timeout=240) as e:
        configure(e)
        for move, limit in [(None, 15360000), (case['played'], 960000), (case['best'], 960000)]:
            pos = b.copy(stack=False)
            if move:
                pos.push_san(move)
            r = e.analyse(pos, chess.engine.Limit(nodes=limit), game=object())
            if r['nodes'] != limit:
                raise ValueError("Wrong node budget")
            answers.append(dict(after=move, nodes=limit, depth=r['depth'],
                                black_cp=r['score'].black().score(mate_score=5000),
                                line=pos.variation_san(r['pv'][:10])))
    return dict(engine=digest(binary), answers=answers)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('binaries', type=Path, nargs=2)
    a = p.parse_args()
    trace = json.loads((Path(__file__).resolve().parents[1] / 'forks/trace.json').read_text())
    case, = [r for r in trace['decisions'] if r['ply'] == 44]
    print(json.dumps(dict(fen=case['fen'], results=[run(path, case) for path in a.binaries]), indent=2))
