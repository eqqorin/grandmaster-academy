"""Test how long each of the changed tactical decisions persists on the original host."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine

from diagnostic import configure, digest, search


def recheck(choices, default, trial):
    flags = json.loads(choices.read_text())['positions']
    if len(flags) != 23 or digest(default) == digest(trial):
        raise ValueError('Expected all 23 changed tactics and two distinct builds')
    rows = {}
    with ExitStack() as stack:
        players = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(path.resolve()), timeout=90))
                   for path in (default, trial)]
        for p in players:
            configure(p)
        for n in (10000, 20000, 80000, 320000):
            results = {}
            for k, item in flags.items():
                board = chess.Board(item['fen'])
                pair = [search(p, board, n) for p in players]
                if any(r['used'] > n or r['used'] <= 0 for r in pair):
                    raise ValueError('Wrong budget')
                moves = [r['choice'] for r in pair]
                if str(n) in item['choices'] and moves != item['choices'][str(n)]:
                    raise ValueError(f'Unexpected cross-host result on {k} at {n}')
                results[k] = pair
            scores = [sum(row[i]['choice'] == flags[k]['answer'] for k,row in results.items())
                      for i in range(2)]
            rows[n] = dict(scores=scores, lines=results)
            print(n, scores, file=sys.stderr, flush=True)
    return dict(inputs=digest(choices), engines=[digest(default), digest(trial)], results=rows)


if __name__ == '__main__':
    print(json.dumps(recheck(*map(Path,sys.argv[1:])), indent=2))
