"""Recheck all archived disagreements at a larger, identical Stockfish node budget."""
from argparse import ArgumentParser
import json
from pathlib import Path
import chess
import chess.engine
from archive import configure, digest, STOCKFISH


def deepen(path, binary):
    if digest(binary) != STOCKFISH:
        raise ValueError('Reference changed')
    out = []
    with chess.engine.SimpleEngine.popen_uci(str(binary.resolve())) as ref:
        configure(ref, True)
        for index, row in enumerate(json.loads(path.read_text())['rows'], 1):
            if row['choices'][0] == row['choices'][1]:
                continue
            b = chess.Board(row['fen'])
            moves = []
            for uci in row['choices']:
                move = b.parse_uci(uci)
                info = ref.analyse(b, chess.engine.Limit(nodes=1500000),
                                   root_moves=[move], game=object())
                score = info['score'].relative
                moves.append(dict(move=b.san(move), cp=score.score(), mate=score.mate(),
                                  depth=info['depth'], pv=b.variation_san(info['pv'][:12])))
            out.append(dict(index=index, fen=row['fen'], versions=moves))
    return out


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('report', type=Path)
    parser.add_argument('stockfish', type=Path)
    args = parser.parse_args()
    print(json.dumps(deepen(args.report, args.stockfish), indent=2))
