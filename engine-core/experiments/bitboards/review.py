"""Score all observed first moves on the four changed hits with the same analysis limit."""
import argparse
import json
from pathlib import Path

import chess
import chess.engine

from match import STOCKFISH, digest
from gauntlet import configure


def review(path, binary):
    if digest(binary) != STOCKFISH:
        raise ValueError('Expected the tested Stockfish 19 binary')
    with chess.engine.SimpleEngine.popen_uci(str(binary)) as engine:
        options = configure(engine, True)
        rows = []
        for case in json.loads(path.read_text())['changed_hits']:
            board = chess.Board(case['fen'])
            moves = {case['target'], *case['at_10000'], *case['at_100000']}
            choices = {}
            for uci in sorted(moves):
                move = board.parse_uci(uci)
                result = engine.analyse(board, chess.engine.Limit(nodes=300000),
                                        game=object(), root_moves=[move])
                if result['pv'][0] != move:
                    raise ValueError('Unconstrained analysis')
                score = result['score'].relative
                choices[uci] = dict(san=board.san(move), cp=score.score(), mate=score.mate(),
                                    depth=result['depth'], line=board.variation_san(result['pv'][:8]))
            rows.append(dict(puzzle=case['puzzle'], target=case['target'], choices=choices))
    return dict(engine=options, requested_nodes_per_move=300000, positions=rows)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('recheck', type=Path)
    parser.add_argument('stockfish', type=Path)
    args = parser.parse_args()
    print(json.dumps(review(args.recheck, args.stockfish.resolve()), indent=2))
