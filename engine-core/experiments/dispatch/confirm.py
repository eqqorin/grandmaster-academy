"""Follow up the missed search at ten times the initial reference budget."""
import json
from pathlib import Path
import sys

import chess.engine
from failures import positions, audit, HERE, digest, require, load, check, configure, search

LIMIT=2400000


def cases():
    findings=audit(load(HERE/'expired.json'))
    for (b,item),result in zip(positions(),findings,strict=True):
        require(item['fen']==result['fen'])
        yield b,result


def measure(ref):
    require(digest(ref)==load(HERE/'verified.json')['sha256'])
    findings=[]
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=120) as sf:
        require(configure(sf,True)==load(HERE/'verified.json')['reference'])
        for b,report in cases():
            free=search(sf,b,LIMIT)
            opts=sorted({*report['scores'],free['choice']})
            findings.append(dict(free=free,forced=[search(sf,b,LIMIT,m) for m in opts]))
    return findings


def verify(data):
    summary=[]
    for (b,report),entry in zip(cases(),data,strict=True):
        check(b,entry['free'],LIMIT)
        for v in entry['forced']:
            check(b,v,LIMIT)
        choices=sorted({*report['scores'],entry['free']['choice']})
        require(choices==[v['choice'] for v in entry['forced']])
        summary.append(dict(round=report['round'],ply=report['ply'],free=entry['free']['choice'],
                            scores={v['choice']:v['score'] for v in entry['forced']}))
    return summary


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        out=verify(load(HERE/'deep.json'))
    else:
        out=measure(Path(sys.argv[1]))
        verify(out)
    print(json.dumps(out,indent=2))
