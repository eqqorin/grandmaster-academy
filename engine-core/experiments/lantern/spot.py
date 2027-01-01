"""Replay only new moves. Reuse already audited control decisions and reference scores."""
from pathlib import Path
import json,sys,chess.engine
from contextlib import ExitStack
HERE=Path(__file__).resolve().parent
PREV=HERE.parent/'rim'
sys.path.insert(0,str(PREV))
import budget
from budget import load,digest,require,check,search,configure,inputs,N,OLD


def study(files=None,raw=None):
    ids=load(HERE/'lock.json')['engines']
    previous=load(PREV/'observations.json')
    budget.study(raw=previous)
    history=previous['rows']
    binary=digest(files[-1]) if files else raw['binary']
    require(binary not in ids and len(binary)==64)
    evidence=dict(binary=binary,source=digest(HERE/'captures.rs'),patch=digest(HERE/'inject.py'),
                  earlier=digest(PREV/'observations.json'),rows=[])
    report=[]
    with ExitStack() as stack:
        if files:
            require([digest(f) for f in files]==[ids[2],binary])
            sf,new=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=240)) for p in files]
            require(configure(sf,True)==load(OLD/'verified.json')['reference'])
            configure(new)
        else:
            rows=iter(raw['rows'])
        for (b,row,n,d),(old,prior) in zip(inputs(),history,strict=True):
            if files:
                results=[search(new,b,m) for m in [n,600000]]
            else:
                results,extra=next(rows)
            scores=dict(row['scores'])
            scores.update({r['choice']:r['score'] for r in prior})
            unseen=sorted({s['choice'] for s in results}-scores.keys())
            if files:extra=[search(sf,b,N,m) for m in unseen]
            for m,r in zip(unseen,extra,strict=True):
                check(b,r,N)
                require(m==r['choice'])
                scores[m]=r['score']
            evidence['rows'].append([results,extra])
            for amount,pair,c in zip([n,600000],old,results,strict=True):
                a=pair[0]
                for r in (a,c):
                    check(b,r,amount)
                    require(r['used']<=amount)
                report.append(dict(game=row['game'],target=amount,original=[row['played'],d],
                                   control=[a['choice'],a['depth'],scores[a['choice']]],
                                   trial=[c['choice'],c['depth'],scores[c['choice']]],
                                   delta=scores[c['choice']]-scores[a['choice']]))
    require(len(report)==10)
    if not files:require(evidence==raw)
    return evidence,report


def bank(binary):
    budget.HERE=HERE
    stats=budget.bank(binary)
    path=HERE.parents[2]/'assets/problems.json'
    capture=set()
    for key,fen,solution,_,kind,*rest in load(path):
        if kind=='mateIn1':continue
        b=chess.Board(fen)
        if b.is_capture(b.parse_uci(solution[0])):capture.add(key)
    for r,name in zip(stats,['bank','deep'],strict=True):
        a=load(OLD/('parent-'+name+'.json'))
        b=load(HERE/('tactics-'+str(r['n'])+'.json'))
        require(b['bank']==digest(path))
        r['capture_total']=len(capture)
        r['capture_score']=[len(set(v['hits'])&capture) for v in (a,b)]
        r['lost_captures']=sorted(set(r['lost'])&capture)
        r['gained_captures']=sorted(set(r['gained'])&capture)
    return stats


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        evidence,report=study(raw=load(HERE/'observations.json'))
        print(json.dumps(dict(cases=report,bank=bank(evidence['binary'])),indent=2))
    else:
        print(json.dumps(study(files=list(map(Path,sys.argv[1:])))[0],indent=2))
