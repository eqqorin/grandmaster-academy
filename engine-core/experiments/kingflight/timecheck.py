"""Audit all clocks, including searches without a completed iteration."""
from pathlib import Path
from statistics import median
import json,chess
from collections import Counter
here=Path(__file__).resolve().parent
ids=json.loads((here/'guard-builds.json').read_text())
def games():
    for p in sorted(here.glob('*.jsonl')):
        if p.stem in {'defenses','shortdraw','longdraw'}:continue
        rows=list(map(json.loads,p.read_text().splitlines()))
        if p.stem.endswith('-start'):
            for i,r in enumerate(rows):
                assert r['hashes']==[ids[p.stem.split('-')[0]],ids['reference']]
                yield p.stem,i,r['ms'],[],r['game']
            continue
        head,*pairs,footer=rows
        assert footer['complete']
        if not head['full_reference']:continue
        assert head['engine_sha256']==[ids[p.stem.split('-')[0]],ids['reference']]
        for r in pairs:
            for g in r['games']:
                yield p.stem,r['index'],head['ms'],r['opening'].split(),g

def scan():
    events=[]
    extras=[]
    clocks={}
    scores=Counter()
    for name,index,ms,opening,g in games():
        scores[g['score']]+=1
        if g['score']!=0:
            extras.append(dict(name=name,index=index,white=not g['white'],outcome=g['termination'],score=g['score']))
        for side in (0,1):
            key=(ms,side)
            group=clocks.setdefault(key,[])
            first=side^g['white']
            for j,(time,(n,d)) in enumerate(zip(g['elapsed_ms'][side],g['search'][first::2],strict=True)):
                assert None not in (n,d)
                group.append([time,n,d])
                if d==0 or n==0:
                    ply=first+2*j
                    b=chess.Board()
                    moves=g['moves'].split()
                    for t in opening+moves[:ply]:b.push_uci(t)
                    events.append(dict(tag=name,index=index,white=not g['white'],ms=ms,side=side,
                                       fen=b.fen(),move=moves[ply],time=time,nodes=n,depth=d))
    assert sum(scores.values())==150
    return dict(scores=dict(wins=scores[1],draws=scores[.5],losses=scores[0]),exceptions=events,nonloss=extras,
                stats=[dict(request_ms=ms,side=side,count=len(rows),median_ms=round(median(t for t,_,_ in rows),2),
                           median_depth=median(d for _,_,d in rows),at_least_twice_budget=sum(t>=2*ms for t,_,_ in rows))
                       for (ms,side),rows in sorted(clocks.items())])
if __name__=='__main__':print(json.dumps(scan(),indent=2))
