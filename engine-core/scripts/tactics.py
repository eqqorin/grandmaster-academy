"""Compare two offline UCI builds on a repeatable equal-node tactics sample."""
import argparse
from collections import Counter
import json
from pathlib import Path
import random
import statistics
import time

import chess
import chess.engine


def compare(baseline, candidate, count, nodes, offset=0, profile=False):
    source = Path(__file__).resolve().parents[2] / 'assets/problems.json'
    positions = json.loads(source.read_text())
    random.Random(317).shuffle(positions)
    totals = Counter()
    seen = set()
    timings = []
    differences = 0
    with (
        chess.engine.SimpleEngine.popen_uci(str(baseline)) as old,
        chess.engine.SimpleEngine.popen_uci(str(candidate)) as new,
    ):
        for puzzle, fen, line, _, theme in positions:
            if theme == 'mateIn1' or fen in seen:
                continue
            if len(seen) < offset:
                seen.add(fen)
                continue
            board = chess.Board(fen)
            target = chess.Move.from_uci(line[0])
            if target not in board.legal_moves:
                raise ValueError(f'Illegal solution in {puzzle}')
            hits = [False, False]
            signatures = [None, None]
            times = [0, 0]
            for side in (len(seen) % 2, 1 - len(seen) % 2):
                start = time.perf_counter_ns()
                reply = (old, new)[side].play(
                    board, chess.engine.Limit(nodes=nodes), game=puzzle,
                    info=chess.engine.INFO_ALL if profile else chess.engine.INFO_NONE)
                times[side] = time.perf_counter_ns() - start
                if reply.move not in board.legal_moves:
                    raise ValueError(f'Illegal reply on {puzzle} from engine {side}')
                hits[side] = reply.move == target
                if profile:
                    info = reply.info
                    line = info['pv']
                    if not line or line[0] != reply.move:
                        raise ValueError(f'Inconsistent principal variation on {puzzle}')
                    replay = board.copy()
                    for move in line:
                        if not replay.is_legal(move):
                            raise ValueError(f'Illegal line on {puzzle} from engine {side}')
                        replay.push(move)
                    signatures[side] = (info['depth'], info['score'], info['nodes'], line)
            if profile:
                timings.append(times[0] / times[1])
                differences += signatures[0] != signatures[1]
            seen.add(fen)
            totals[tuple(hits)] += 1
            if len(seen) == offset + count:
                break
    if len(seen) != offset + count:
        raise ValueError('Too few distinct positions')
    result = dict(positions=count, nodes_per_position=nodes,
                  both=totals[True, True], neither=totals[False, False],
                  baseline_only=totals[True, False], candidate_only=totals[False, True])
    if offset:
        result['offset'] = offset
    if profile:
        result.update(search_differences=differences,
                      median_baseline_over_candidate_ms=round(statistics.median(timings), 4))
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('baseline', type=Path)
    parser.add_argument('candidate', type=Path)
    parser.add_argument('--count', type=int, default=120)
    parser.add_argument('--nodes', type=int, default=10000)
    parser.add_argument('--offset', type=int, default=0, help='Skip this many distinct eligible FENs')
    parser.add_argument('--profile', action='store_true',
                        help='Compare scores, nodes, complete lines, depth and elapsed times')
    args = parser.parse_args()
    if args.offset < 0 or min(args.count, args.nodes) < 1 or args.baseline.samefile(args.candidate):
        parser.error('Use different binaries and positive counts')
    print(json.dumps(compare(args.baseline.resolve(), args.candidate.resolve(), args.count, args.nodes,
                             args.offset, args.profile)))
