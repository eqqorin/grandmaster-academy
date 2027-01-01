"""Check that worker reuse changes no completed root search."""
from contextlib import ExitStack
from pathlib import Path
import json
import sys

import chess.engine
from short_clock import HERE, cases
sys.path.insert(0,str(HERE.parent / 'pawn_center'))
from targets import configure, result, digest
from audit import compare


def check(paths):
    pairs = []
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=90))
                   for p in paths]
        for e in engines:
            configure(e)
        for b in cases():
            row = dict(fen=b.fen(),moves=' '.join(m.uci() for m in b.move_stack),searches=[])
            for n in (1,10000,20000):
                a,c=[result(e,b,n) for e in engines]
                if n>1 and a!=c:
                    raise ValueError('Completed search changed')
                row['searches'].append(dict(budget=n,old=a,new=c))
            pairs.append(row)
    report=compare(paths,10000,selector=lambda b:False,subset='unused')
    if report['other']['count']!=1279 or report['other']['signatures_changed']:
        raise ValueError('Expected 1279 unchanged results')
    return dict(sha256=list(map(digest,paths)), cases=pairs, puzzles=report['other'])


if __name__=='__main__':
    data=check([Path(p) for p in sys.argv[1:]])
    (HERE/'baseline.json').write_text(json.dumps(data,indent=2)+'\n')
    print(data['puzzles'])
