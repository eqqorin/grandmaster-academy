"""Measure the starting imbalance in all 20 conversion exercises from White's perspective."""
from argparse import ArgumentParser
import json
from pathlib import Path
import chess
import chess.engine
from archive import STOCKFISH, configure, digest, positions


def scores(binary):
    if digest(binary) != STOCKFISH:
        raise ValueError('Unexpected reference')
    with chess.engine.SimpleEngine.popen_uci(str(binary.resolve())) as engine:
        settings = configure(engine, True)
        rows = []
        for i, case in enumerate(positions(), 1):
            b = chess.Board(case['fen'])
            info = engine.analyse(b, chess.engine.Limit(nodes=500000), game=object())
            value = info['score'].white()
            rows.append(dict(diagram=i, fen=case['fen'], cp_white=value.score(),
                             mate_white=value.mate(), depth=info['depth'],
                             nodes=info['nodes'], line=b.variation_san(info['pv'][:6])))
        return dict(reference=settings, requested_nodes=500000, starts=rows)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('stockfish', type=Path)
    args = parser.parse_args()
    print(json.dumps(scores(args.stockfish), indent=2))
