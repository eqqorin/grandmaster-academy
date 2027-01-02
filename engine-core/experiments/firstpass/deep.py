"""Recheck every persistent 75 cp gap from the first two turns at a larger node budget."""
import json
from pathlib import Path
import sys

import chess.engine
from starts import starts, load, digest, require, HERE, configure, search, check, audit

LIMIT=2400000


def selection():
    evidence=load(HERE/'starts.json')
    summary=load(HERE/'opening.json')
    require(summary==audit(evidence))
    remaining={(x['round'],x['ply']):x for x in summary['persistent']}
    for b,record in starts():
        key=record['rd'],record['ply']
        if key in remaining:
            yield b, record, remaining.pop(key)
    require(not remaining)


def choices(row,cf,sf):
    return sorted({*row['choices'],row['reference'],cf['choice'],sf['choice']})


def probe(trial,ref):
    require([digest(p) for p in (trial,ref)]==load(HERE/'screen.json')['engines'][1:3])
    with chess.engine.SimpleEngine.popen_uci(str(trial.resolve()),timeout=180) as a, \
            chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=180) as b:
        configure(a)
        require(configure(b,True)==load(HERE/'verified.json')['reference'])
        for board,case,row in selection():
            cf=search(a,board,LIMIT)
            sf=search(b,board,LIMIT)
            forced=[search(b,board,LIMIT,m) for m in choices(row,cf,sf)]
            yield dict(case=case,cf=cf,sf=sf,forced=forced)


def verify(data):
    for (board,case,row),r in zip(selection(),data,strict=True):
        require(case==r['case'] and r['cf']['used']<=LIMIT)
        for item in (r['cf'],r['sf']):
            check(board,item,LIMIT)
        for move,item in zip(choices(row,r['cf'],r['sf']),r['forced'],strict=True):
            check(board,item,LIMIT)
            require(move==item['choice'])


if __name__=='__main__':
    data=load(HERE/'deep.json') if sys.argv[1]=='--audit' else list(probe(*map(Path,sys.argv[1:])))
    verify(data)
    print(json.dumps(data,indent=2))
