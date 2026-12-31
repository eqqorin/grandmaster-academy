"""Find every changed puzzle hit, then repeat just those searches with more nodes."""
import argparse
import json
from pathlib import Path
import random

import chess
import chess.engine

SOURCE = Path(__file__).resolve().parents[3] / 'assets' / 'problems.json'


def solve(engine, board, nodes):
    reply = engine.play(board, chess.engine.Limit(nodes=nodes), game=object())
    if reply.move not in board.legal_moves:
        raise ValueError('Illegal reply')
    return reply.move.uci()


def compare(prior, candidate):
    puzzles = json.loads(SOURCE.read_text())
    random.Random(317).shuffle(puzzles)
    changed = []
    seen = set()
    with (chess.engine.SimpleEngine.popen_uci(str(prior)) as old,
          chess.engine.SimpleEngine.popen_uci(str(candidate)) as new):
        for puzzle, fen, line, _, theme in puzzles:
            if theme == 'mateIn1' or fen in seen:
                continue
            seen.add(fen)
            board = chess.Board(fen)
            board.parse_uci(line[0])
            answers = [solve(engine, board, 10000) for engine in (old, new)]
            if answers.count(line[0]) == 1:
                changed.append(dict(puzzle=puzzle, fen=fen, target=line[0], at_10000=answers))
        for row in changed:
            board = chess.Board(row['fen'])
            row['at_100000'] = [solve(engine, board, 100000) for engine in (old, new)]
    return dict(positions=len(seen), changed_hits=changed)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('prior', type=Path)
    parser.add_argument('candidate', type=Path)
    args = parser.parse_args()
    print(json.dumps(compare(args.prior.resolve(), args.candidate.resolve()), indent=2))
