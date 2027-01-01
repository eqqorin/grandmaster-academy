"""Time complete UCI requests on the same 20 FENs, alternating which engine goes first."""
from argparse import ArgumentParser
from contextlib import ExitStack
import json
from pathlib import Path
from statistics import median
from time import perf_counter_ns

import chess
import chess.engine

from decisions import ORIGIN, NODES, digest


def measure(paths):
    starts = json.loads((ORIGIN / 'restricted/starts.json').read_text())['starts']
    boards = [chess.Board(d['fen']) for d in starts]
    limit = chess.engine.Limit(nodes=NODES)
    rows = []
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve())))
                   for p in paths]
        for engine in engines:
            engine.play(boards[0], limit, game=object())
        for run in range(6):
            times, nodes = [0, 0], [0, 0]
            for j, board in enumerate(boards):
                first = (run + j) % 2
                for side in (first, 1 - first):
                    start = perf_counter_ns()
                    result = engines[side].play(board, limit, game=object(), info=chess.engine.INFO_BASIC)
                    times[side] += perf_counter_ns() - start
                    if result.move not in board.legal_moves or not 0 < result.info['nodes'] <= NODES:
                        raise ValueError('Unexpected move or visited node count')
                    nodes[side] += result.info['nodes']
            nps = [round(n * 1e9 / t) for n, t in zip(nodes, times)]
            rows.append(dict(nodes=nodes, elapsed_ns=times, nps=nps))
    return dict(sha256=[digest(p) for p in paths], positions=len(boards), limit=NODES,
                median_nps=[median(r['nps'][j] for r in rows) for j in (0, 1)], runs=rows)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('binary', type=Path, nargs=2)
    args = parser.parse_args()
    print(json.dumps(measure(args.binary), indent=2))
