"""Retest the two difficult rook endings and the main move from round 193 on the updated draft default."""
from pathlib import Path
import sys,json
from turning import position,search,check,configure
from build import HERE,digest,load,require
import chess.engine

BUDGETS=(12000,150000,600000,2400000,8000000)


def cases():
    yield 'round-193',position(),'Ra4'
    for r in load(HERE/'rooks.json')['cases']:
        yield r['key'],chess.Board(r['fen']),r['best']


def run(path):
    rows=[]
    with chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=240) as e:
        configure(e)
        for tag,b,m in cases():
            lines=[]
            for n in BUDGETS:
                s=search(e,b,n)
                check(b,s,n)
                require(s['used']<=n)
                lines.append(s)
            print(tag, m, [s['choice'] for s in lines],file=sys.stderr,flush=True)
            rows.append(dict(tag=tag,fen=b.fen(),reference=m,lines=lines))
    return dict(engine=digest(path),source=digest(HERE/'turning.json'),rooks=digest(HERE/'rooks.json'),
        rows=rows)


if __name__=='__main__':
    print(json.dumps(run(Path(sys.argv[1])),indent=2))
