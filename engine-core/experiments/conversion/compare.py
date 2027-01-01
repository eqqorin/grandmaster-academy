"""Compare exact search details and first choices for both subsets at a fixed node count."""
from argparse import ArgumentParser
from contextlib import ExitStack
import json
from pathlib import Path
import random
import sys

import chess
import chess.engine

CORE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(CORE / 'experiments/rook_endings'))
from verify import signature
from archive import digest


def rooks(board):
    return board.rooks and not (board.queens | board.bishops | board.knights)


def compare(paths, nodes, *, selector=rooks, subset='rooks'):
    source = CORE.parent / 'assets/problems.json'
    records = json.loads(source.read_text())
    random.Random(317).shuffle(records)
    seen = set()
    result = {k: dict(count=0, hits=[0, 0], signatures_changed=0, gained=[], lost=[])
              for k in (subset, 'other')}
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(b.resolve())))
                   for b in paths]
        for key, fen, line, _, theme in records:
            if theme == 'mateIn1' or fen in seen:
                continue
            seen.add(fen)
            board = chess.Board(fen)
            row = result[subset if selector(board) else 'other']
            row['count'] += 1
            responses = [None, None]
            for side in (len(seen) % 2, 1 - len(seen) % 2):
                responses[side] = signature(engines[side], board, nodes)
            row['signatures_changed'] += int(responses[0] != responses[1])
            hits = [response[0] == board.parse_uci(line[0]) for response in responses]
            for i, hit in enumerate(hits):
                row['hits'][i] += int(hit)
            if hits[0] != hits[1]:
                row['gained' if hits[1] else 'lost'].append(key)
    return dict(sha256=[digest(p) for p in paths], nodes=nodes, **result)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('binary', nargs=2, type=Path)
    parser.add_argument('nodes', type=int)
    args = parser.parse_args()
    report = compare(args.binary, args.nodes)
    print(json.dumps(report, indent=2))
    if (report['other']['count'] != 1080 or report['rooks']['count'] != 199
            or report['other']['signatures_changed']):
        raise SystemExit('Non-rook isolation or sample mismatch')
