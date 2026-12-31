"""Compare two offline UCI builds on a repeatable equal-node tactics sample."""
import argparse
from collections import Counter
import json
from pathlib import Path
import random

import chess
import chess.engine


def compare(baseline, candidate, count, nodes):
    source = Path(__file__).resolve().parents[2] / 'assets/problems.json'
    positions = json.loads(source.read_text())
    random.Random(317).shuffle(positions)
    totals = Counter()
    seen = set()
    with (
        chess.engine.SimpleEngine.popen_uci(str(baseline)) as old,
        chess.engine.SimpleEngine.popen_uci(str(candidate)) as new,
    ):
        for puzzle, fen, line, _, theme in positions:
            if theme == 'mateIn1' or fen in seen:
                continue
            board = chess.Board(fen)
            target = chess.Move.from_uci(line[0])
            if target not in board.legal_moves:
                raise ValueError(f'Illegal solution in {puzzle}')
            hits = [False, False]
            for side in (len(seen) % 2, 1 - len(seen) % 2):
                reply = (old, new)[side].play(board, chess.engine.Limit(nodes=nodes), game=puzzle)
                if reply.move not in board.legal_moves:
                    raise ValueError(f'Illegal reply on {puzzle} from engine {side}')
                hits[side] = reply.move == target
            seen.add(fen)
            totals[tuple(hits)] += 1
            if len(seen) == count:
                break
    if len(seen) != count:
        raise ValueError('Too few distinct positions')
    return dict(positions=count, nodes_per_position=nodes,
                both=totals[True, True], neither=totals[False, False],
                baseline_only=totals[True, False], candidate_only=totals[False, True])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('baseline', type=Path)
    parser.add_argument('candidate', type=Path)
    parser.add_argument('--count', type=int, default=120)
    parser.add_argument('--nodes', type=int, default=10000)
    args = parser.parse_args()
    if min(args.count, args.nodes) < 1 or args.baseline.samefile(args.candidate):
        parser.error('Use different binaries and positive counts')
    print(json.dumps(compare(args.baseline.resolve(), args.candidate.resolve(), args.count, args.nodes)))
