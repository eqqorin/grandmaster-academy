"""Post-selection review of all new choices. No role in ranking."""
from pathlib import Path
import json
import sys
import chess.engine
from corpus import ROOT
from branches_cf import OLD, positions, configure, check, require, search, load, digest, audit, BUDGETS

LIMIT=2400000
NAMES=('parent','network')


def cases(d):
    inputs=[load(ROOT/'levers/parent.json'),load(d/'network.json')]
    for data in inputs:
        audit(data)
    for i, ((b, info), orig) in enumerate(zip(positions(), load(OLD/'large.json')['rows'],strict=True)):
        moves={name:[v['choice'] for v in data['rows'][i]['root']] for name,data in zip(NAMES,inputs,strict=True)}
        known=load(ROOT/'levers/evaluation.json')['rows'][i]['scores']
        require(all(known[x['choice']]==x['score'] for x in orig['lines']))
        extra=sorted({m for row in moves.values() for m in row}-set(known))
        yield b,info,moves,known,extra


def collect(d,exe):
    require(digest(exe)==load(OLD/'verified.json')['sha256'])
    rows=[]
    with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()),timeout=120) as sf:
        require(configure(sf,True)==load(OLD/'verified.json')['reference'])
        for b,info,_,_,extra in cases(d):
            rows.append(dict(game=info['game'],lines=[search(sf,b,LIMIT,m) for m in extra]))
    return dict(reference=digest(exe),source=digest(OLD/'large.json'),rows=rows)


def verify(d,data):
    require(data['reference']==load(OLD/'verified.json')['sha256'] and data['source']==digest(OLD/'large.json'))
    table=[]
    for (b,info,moves,known,extra),v in zip(cases(d),data['rows'],strict=True):
        require(v['game']==info['game'] and extra==[x['choice'] for x in v['lines']])
        for line in v['lines']:
            check(b,line,LIMIT)
            known[line['choice']]=line['score']
        require(max(abs(i) for i in known.values())<9000)
        scores={name:[known[m] for m in row] for name,row in moves.items()}
        table.append(dict(game=info['game'],reference=info['reference'],scores=known,moves=moves,
                          gaps={k:[known[info['reference']]-x for x in row] for k,row in scores.items()}))
    out={}
    for k in NAMES:
        out[k]=[dict(nodes=n,match=sum(r['moves'][k][i]==r['reference'] for r in table),
                     gap_sum=sum(r['gaps'][k][i] for r in table),
                     large=sum(r['gaps'][k][i]>=100 for r in table))
                for i,n in enumerate(BUDGETS)]
    return dict(summary=out,rows=table)


if __name__=='__main__':
    d=Path(sys.argv[1])
    if sys.argv[2]=='--audit':
        result=verify(d,load(d/'extra.json'))
    else:
        result=collect(d,Path(sys.argv[2]))
        verify(d,result)
    print(json.dumps(result,indent=2))
