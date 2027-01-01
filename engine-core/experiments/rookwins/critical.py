"""Deeply check the largest remaining reference gap, with real history."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import sys
import chess.engine
from common import HERE,load,require,digest
from runpy import run_path
positions=run_path(str(HERE/'early.py'))['positions']
from delay import search,configure,check

REFERENCE=2400000
TRIAL=8000000


def critical():
    rows=load(HERE/'decisions.json')['rows']
    row=max(rows,key=lambda v:v['confirmed_gap']-v['deltas'][-1])
    info,game=list(positions())[row['game']-1]
    require(info['round']==row['round'] and info['color']==row['color'])
    b,original=next((b,m) for b,m in game if b.ply()+1==row['ply'])
    require(b.fen()==row['fen'] and original==row['played'])
    return row,b,sorted({original,row['reference'],row['deep'][-1]})


def child(b,m):
    branch=b.copy()
    branch.push_san(m)
    return branch


def compare(engine,ref):
    row,b,choices=critical()
    hashes=load(HERE/'lock.json')['engines'][1:3]
    require(hashes==[digest(engine),digest(ref)])
    def native():
        with chess.engine.SimpleEngine.popen_uci(str(engine.resolve()),timeout=300) as e:
            configure(e)
            free=search(e,b,TRIAL)
            replies=[search(e,child(b,m),REFERENCE) for m in choices]
            return dict(free=free,replies=replies)
    def teacher():
        with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=300) as e:
            require(configure(e,True)==load(HERE/'verified.json')['reference'])
            free=search(e,b,REFERENCE)
            forced=[search(e,b,REFERENCE,m) for m in choices]
            return dict(free=free,forced=forced)
    with ThreadPoolExecutor(2) as pool:
        jobs=[pool.submit(fn) for fn in (native,teacher)]
        a,v=[j.result() for j in jobs]
    return dict(engines=hashes,source=digest(HERE/'decisions.json'),fen=b.fen(),
                moves=choices,trial=a,reference=v)


def audit(r):
    row,b,choices=critical()
    require(r['source']==digest(HERE/'decisions.json') and r['moves']==choices)
    require(r['engines']==load(HERE/'lock.json')['engines'][1:3] and r['fen']==b.fen())
    trial=r['trial']
    ref=r['reference']
    check(b,trial['free'],TRIAL)
    check(b,ref['free'],REFERENCE)
    scores={}
    for m,a,v in zip(choices,trial['replies'],ref['forced'],strict=True):
        check(child(b,m),a,REFERENCE)
        check(b,v,REFERENCE)
        require(v['choice']==m and a['used']<=REFERENCE)
        scores[m]=dict(child_estimate=-a['score'],forced=v['score'])
    return dict(round=row['round'],ply=row['ply'],played=row['played'],trial=trial['free']['choice'],
                reference=ref['free']['choice'],scores=scores)


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        value=audit(load(HERE/'critical.json'))
    else:
        value=compare(*map(Path,sys.argv[1:]))
        audit(value)
    print(json.dumps(value,indent=2))
