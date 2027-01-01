"""Differential test for the restricted version on both sides of the material gate."""
from argparse import ArgumentParser
from contextlib import ExitStack
import json
from pathlib import Path
import random
import chess
import chess.engine
from screen import CORE


def signature(engine, board, nodes):
    result = engine.play(board, chess.engine.Limit(nodes=nodes), info=chess.engine.INFO_ALL,
                         game=object())
    info = result.info
    if result.move != info['pv'][0] or result.move not in board.legal_moves or info['nodes'] > nodes:
        raise ValueError('Invalid search result')
    board.variation_san(info['pv'])
    return result.move, info['score'], info['nodes'], info['depth'], info['pv']


def verify(paths, budget):
    cases = json.loads((CORE.parent / 'assets/problems.json').read_text())
    random.Random(317).shuffle(cases)
    seen = set()
    stats = {key: dict(positions=0, hits=0, mismatches=[]) for key in ('other', 'rooks')}
    with ExitStack() as stack:
        before, trial, final = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve())))
                                for p in paths]
        for key, fen, line, _, theme in cases:
            if theme == 'mateIn1' or fen in seen:
                continue
            seen.add(fen)
            board = chess.Board(fen)
            rooks = bool(board.rooks) and not (board.knights | board.bishops | board.queens)
            bucket = stats['rooks' if rooks else 'other']
            expected = signature(trial if rooks else before, board, budget)
            actual = signature(final, board, budget)
            bucket['positions'] += 1
            bucket['hits'] += int(actual[0] == board.parse_uci(line[0]))
            if actual != expected:
                bucket['mismatches'].append(key)
    return dict(nodes=budget, **stats)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('engines', nargs=3, type=Path, metavar='ENGINE')
    parser.add_argument('nodes', type=int)
    args = parser.parse_args()
    data = verify(args.engines, args.nodes)
    print(json.dumps(data, indent=2))
    if (data['other']['positions'] != 1080 or data['rooks']['positions'] != 199
            or data['other']['mismatches'] or data['rooks']['mismatches']):
        raise SystemExit('Search equivalence failed')
