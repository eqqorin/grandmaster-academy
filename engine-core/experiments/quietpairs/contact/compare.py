"""Re-use matching 2.4M-node lines and request only genuinely new moves."""
from pathlib import Path
import json,sys
import chess.engine
from build import HERE,EXP
Q=EXP/'quietpairs'
sys.path.insert(0,str(Q))
import revisit
from revisit import load,digest,require,check,search,configure,cases,LIMIT


def data():
    runs=load(HERE/'moves.json')
    require([r['engine'] for r in runs]==['firstpass','quietpairs'])
    for run in runs:
        require(digest(HERE/run['engine']/'target/release/uci')==run['binary'])
        require(digest(Q/'revisit.json')==run['source'])
    records=load(Q/'revisit.json')
    require(revisit.audit(records)==load(Q/'confirmed.json'))
    for (b,item),r,old,new in zip(cases(),records['rows'],*(d['rows'] for d in runs),strict=True):
        require(item==r['item'] and item['game']==old['game']==new['game'])
        cache={line['choice']:line['score'] for line in r['lines']}
        extra=load(HERE.parent/'castle/extra.json')
        for line in next(s['lines'] for s in extra if s['game']==item['game']):
            check(b,line,LIMIT)
            cache[line['choice']]=line['score']
        need=set()
        for row in (old,new):
            for tag in ('plain','reply'):
                line=row[tag]
                check(b,line,item['nodes'])
                require(line['used']<=item['nodes'])
                if line['choice'] not in cache:
                    need.add(line['choice'])
        yield b,r,old,new,cache,sorted(need)


def run(ref):
    require(digest(ref)==load(Q/'verified.json')['sha256'])
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=150) as sf:
        require(configure(sf,True)==load(Q/'verified.json')['reference'])
        return [dict(game=r['item']['game'],lines=[search(sf,b,LIMIT,m) for m in need])
                for b,r,old,new,cache,need in data()]


def audit(evidence):
    results={'firstpass':[],'quietpairs':[]}
    mismatches=[]
    for (b,r,old,new,cache,need),row in zip(data(),evidence,strict=True):
        item=r['item']
        require(row['game']==item['game'])
        for m,line in zip(need,row['lines'],strict=True):
            require(m==line['choice'])
            check(b,line,LIMIT)
            cache[m]=line['score']
        ref=r['free']['choice']
        if new['plain']['choice']!=item['played'] or new['plain']['depth']!=item['depth']:
            mismatches.append(item['game'])
        for tag,a in zip(results,(old,new),strict=True):
            x,y=a['plain']['choice'],a['reply']['choice']
            results[tag].append(dict(game=item['game'],legal=a['can_castle'],reference=ref,
                                     baseline=x,trial=y,baseline_gap=cache[ref]-cache[x],
                                     trial_gap=cache[ref]-cache[y],gain=cache[y]-cache[x]))
    def stats(rows):
        return dict(eligible=sum(r['legal'] for r in rows),changed=sum(r['trial']!=r['baseline'] for r in rows),
                    old=sum(r['baseline_gap'] for r in rows),new=sum(r['trial_gap'] for r in rows),
                    focus=next(r['gain'] for r in rows if r['game']==11))
    counts={k:stats(v) for k,v in results.items()}
    screen=not mismatches and any(v['focus']>0 for v in counts.values()) and all(v['new']<=v['old'] for v in counts.values())
    return dict(inputs=digest(HERE/'moves.json'),extra=sum(len(v['lines']) for v in evidence),
                mismatches=mismatches,keep_for_testing=screen,summary=counts,detail=results)


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        result=audit(load(HERE/'extra.json'))
    else:
        result=run(Path(sys.argv[1]))
        audit(result)
    print(json.dumps(result,indent=2))
