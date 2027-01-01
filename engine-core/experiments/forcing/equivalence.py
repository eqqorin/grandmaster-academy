"""Compare each evasion build against its own exact pre-filter results."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine
from positions import HERE, previous, history
from games import digest
from audit import compare
from check import capture


def verify(baseline, guarded, filtered, both, budget):
    cases = previous() + json.loads((HERE / 'positions.json').read_text())
    report = json.loads((HERE / 'checks.json').read_text())
    if [digest(baseline),digest(guarded)] != [report['sha256'][i] for i in (0,2)]:
        raise ValueError('Wrong control builds')
    for name, a, b in [('default',baseline,filtered),('guarded',guarded,both)]:
        with ExitStack() as stack:
            e = stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(b.resolve()),timeout=120))
            for row in report['rows']:
                board = history(cases[row['index']], 'moves')
                if capture(e,board) != row[name]:
                    raise ValueError((name,row['index']))
        stats = compare([a,b],budget)
        if any(stats[group]['signatures_changed'] for group in ('rooks','other')):
            raise ValueError('Search changed after evasion filter')
        yield dict(build=name, histories=len(cases), history_nodes=report['nodes'], puzzles=stats)


if __name__ == '__main__':
    print(json.dumps(list(verify(*map(Path,sys.argv[1:5]),int(sys.argv[5]))),indent=2))
