"""Diagnostic comparison using full histories from the fixed-depth study."""
from contextlib import ExitStack
import json
from pathlib import Path
from statistics import median
import sys
from time import perf_counter_ns

import chess.engine

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'quiescence'))
from fixed import configure, digest, positions


def run(paths):
    inputs = positions()
    if len(inputs) != 128 or len(paths) != 2 or len(set(map(digest, paths))) != 2:
        raise ValueError('Unexpected sample or builds')
    rows = []
    with ExitStack() as stack:
        players = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()), timeout=90))
                   for p in paths]
        for p in players:
            configure(p)
        for i, board in enumerate(inputs):
            pair = [None, None]
            for side in (i%2, 1-i%2):
                start = perf_counter_ns()
                info = players[side].analyse(board, chess.engine.Limit(depth=7), game=object())
                elapsed = perf_counter_ns() - start
                if not info['pv'] or info['nodes'] < 1 or not (info['depth']==7 or info['score'].is_mate()):
                    raise ValueError(board.fen())
                board.variation_san(info['pv'])
                pair[side] = dict(depth=info['depth'], score=str(info['score'].relative),
                                  pv=[m.uci() for m in info['pv']], nodes=info['nodes'], ns=elapsed)
            rows.append(dict(fen=board.fen(), pair=pair))
    def total(field):
        return [sum(r['pair'][i][field] for r in rows) for i in range(2)]
    def ratio(field):
        return round(median(r['pair'][0][field]/r['pair'][1][field] for r in rows), 5)
    pairs = [r['pair'] for r in rows]
    return dict(engines=list(map(digest,paths)), positions=len(rows), nodes=total('nodes'), ns=total('ns'),
                median_default_over_trial_nodes=ratio('nodes'), median_default_over_trial_time=ratio('ns'),
                reduced=sum(a['nodes']>b['nodes'] for a,b in pairs),
                changed=sum(a['pv'][0]!=b['pv'][0] for a,b in pairs),
                different_score=sum(a['score']!=b['score'] for a,b in pairs), rows=rows)


if __name__ == '__main__':
    print(json.dumps(run(list(map(Path, sys.argv[1:]))),indent=2))
