"""Follow-up diagnostic. Recheck the two earlier mate positions at the same limits."""
from pathlib import Path
import sys
import json
import chess.engine

from defense import situations, check, configure, digest, search, require, load, HERE, LIMIT

BEFORE=HERE.parent/'escapes/bench-both.json'


def collect(engine,ref,bench=HERE/'guard-bench.json'):
    base=load(HERE/'delays.json')
    require(digest(engine)==load(bench)['engine'])
    require(digest(ref)==load(HERE/'verified.json')['sha256'])
    out=[]
    with chess.engine.SimpleEngine.popen_uci(str(engine.resolve()),timeout=120) as cf, \
            chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=120) as sf:
        configure(cf)
        require(configure(sf,True)==load(HERE/'verified.json')['reference'])
        for (b,item),prior in zip(situations(),base,strict=True):
            lines=[search(cf,b,n) for n in (item['nodes'],150000,600000,LIMIT)]
            known={v['choice']:v for v in prior['checks']}
            opts=sorted({v['choice'] for v in lines}-set(known))
            extra=[search(sf,b,LIMIT,m) for m in opts]
            out.append(dict(item=item,trial=lines,extra=extra))
    return dict(parent=digest(HERE/'delays.json'),engine=digest(engine),reference=digest(ref),rows=out)


def audit(report,bench=HERE/'guard-bench.json'):
    require(report['parent']==digest(HERE/'delays.json'))
    require(report['reference']==load(HERE/'verified.json')['sha256'])
    prior=load(BEFORE)
    after=load(bench)
    require(report['engine']==after['engine'])
    require(all(prior[k]==after[k] for k in ('puzzles','diagrams','extras')))
    changes={}
    for n in ('10000','20000'):
        a,c=[v['benchmark'][n]['missed'] for v in (prior,after)]
        require(len(c)==1279-after['benchmark'][n]['solved'])
        changes[n]=dict(before=1279-len(a),after=1279-len(c),fixed=sorted(set(a)-set(c)),
                        lost=sorted(set(c)-set(a)),other=sorted(k for k in a.keys()&c.keys() if a[k]!=c[k]))
    summary=[]
    for (b,item),old,row in zip(situations(),load(HERE/'delays.json'),report['rows'],strict=True):
        require(old['item']==row['item']==item)
        known={v['choice']:v['score'] for v in old['checks']}
        require([v['choice'] for v in row['extra']]==sorted({v['choice'] for v in row['trial']}-set(known)))
        for q in row['extra']:
            check(b,q,LIMIT)
            known[q['choice']]=q['score']
        for a,c in zip(old['trial'],row['trial'],strict=True):
            check(b,c,a['requested'])
            require(0<c['used']<=a['requested'])
            summary.append(dict(round=item['round'],budget=c['requested'],used=c['used'],depth=c['depth'],
                       prior=a['choice'],now=c['choice'],safe=c['choice'] in item['safe'],
                       estimated=c['score'],forced=known[c['choice']]))
    return dict(benchmark=changes,drills_unchanged=prior['drills']==after['drills'],delays=summary)


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        result=audit(load(HERE/'guard.json'))
    else:
        result=collect(*map(Path,sys.argv[1:]))
        audit(result)
    print(json.dumps(result,indent=2))
