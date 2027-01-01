"""Which part of the mate change alters the first choice? Retain all five cases."""
from differences import HERE,PATH,positions,load,require,digest,search,check,configure
from pathlib import Path
from contextlib import ExitStack
import sys,json,chess.engine

LIMITS=(24000,96000)
DEPTH_CHECK=480000


def investigate(paths=None,stored=None):
    lock=load(HERE/'lock.json')
    baseline,guard,ref,_=lock['engines']
    horizon=load(HERE.parent/'invasion/checks.json')['horizon']['binary']
    order=[ref,baseline,horizon,guard]
    out=dict(order=order,log=digest(PATH),rows=[])
    changes=load(HERE/'divergence.json')
    summary=[]
    with ExitStack() as stack:
        if paths:
            require([digest(p) for p in paths]==order)
            sf,*engines=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=150)) for p in paths]
            require(configure(sf,True)==load(HERE/'verified.json')['reference'])
            for e in engines:configure(e)
        else:
            rows=iter(stored['rows'])
        for idx,(b,case) in enumerate(positions()):
            earlier=changes['changes'][idx]
            require(case['offset']==earlier['offset'])
            if paths:
                searches=[[search(e,b,n) for e in engines] for n in LIMITS]
            else:
                searches,forced=next(rows)
            for n,batch in zip(LIMITS,searches,strict=True):
                require(len(batch)==3)
                for s in batch:
                    check(b,s,n)
                    require(0<s['used']<=n)
            names=sorted({case['trial'],case['parent'],*(s['choice'] for batch in searches for s in batch)})
            if paths:forced=[search(sf,b,DEPTH_CHECK,m) for m in names]
            require(names==[r['choice'] for r in forced])
            for r in forced:check(b,r,DEPTH_CHECK)
            out['rows'].append([searches,forced])
            original=[case['parent'],case['trial']]
            scores={r['choice']:r['score'] for r in forced}
            choices=[[r['choice'] for r in batch] for batch in searches]
            summary.append(dict(offset=case['offset'],original=original,cold=choices,
                reproduced=original==choices[0][::2],scores=scores,
                delta=scores[original[1]]-scores[original[0]]))
    require(len(summary)==changes['diverged'])
    if not paths:require(stored==out)
    return out,summary


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(investigate(stored=load(HERE/'parts.json'))[1],indent=2))
    else:
        print(json.dumps(investigate(paths=list(map(Path,sys.argv[1:])))[0],separators=(',',':')))
