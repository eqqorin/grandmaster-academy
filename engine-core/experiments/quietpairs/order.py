"""Exploratory comparison of all deep holdout pairs after equal child searches."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json,sys
import chess.engine
import numpy as np
from examples import HERE,OLD,digest,require,load
from stability import BUDGET,boards,check,configure,data,sample,search

LIMIT=24000


def inputs(work):
    source,_=data(work)
    reference=load(HERE/'deep.json')
    require(reference['sha']==load(OLD/'verified.json')['sha256'])
    for r,row in zip(sample(work),reference['rows'],strict=True):
        require(r[0]==row['id'] and source[r[0]][0]=='test')
        children=list(boards(source[r[0]]))
        for b,fen,line in zip(children,r[3],row['lines'],strict=True):
            require(b.fen()==fen)
            check(b,line,BUDGET)
        yield r[0],r[2],children,row['lines']


def identities():
    return [load(OLD/'screen.json')['engines'][1],load(HERE/'build.json')['uci']]


def run(work,base,trial):
    require([digest(base),digest(trial)]==identities())
    cases=list(inputs(work))
    def probe(exe):
        with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()),timeout=120) as engine:
            configure(engine)
            return [[search(engine,b,LIMIT) for b in children] for _,_,children,_ in cases]
    with ThreadPoolExecutor(max_workers=2) as pool:
        a,c=pool.map(probe,(base,trial))
    return dict(source=digest(HERE/'deep.json'),engines=identities(),
                rows=[dict(id=i,base=old,trial=new) for (i,_,_,_),old,new in zip(cases,a,c,strict=True)])


def gap(lines):
    # Lower reply scores favor the original mover. A positive gap prefers the second move.
    return lines[0]['score']-lines[1]['score']


def cost(target,prediction):
    if target*prediction>0:
        return 0
    return abs(target)*(1 if prediction else .5)


def audit(work,report):
    require(report['source']==digest(HERE/'deep.json') and report['engines']==identities())
    groups=[]
    rows=[]
    for (i,g,children,lines),case in zip(inputs(work),report['rows'],strict=True):
        require(i==case['id'])
        for tag in ('base','trial'):
            for b,line in zip(children,case[tag],strict=True):
                check(b,line,LIMIT)
                require(line['used']<=LIMIT)
        target,a,c=map(gap,(lines,case['base'],case['trial']))
        groups.append(g)
        rows.append(dict(id=i,reference=target,base=a,trial=c,delta=cost(target,c)-cost(target,a)))
    def aggregate(k):
        clear=[v for v in rows if abs(v['reference'])>=30]
        costs=[cost(r['reference'],r[k]) for r in rows]
        return dict(clear=len(clear),correct=sum(v['reference']*v[k]>0 for v in clear),
                    reversed=sum(v['reference']*v[k]<0 for v in clear),tied=sum(v[k]==0 for v in clear),
                    mean_cost=sum(costs)/len(rows),worst=max(costs))
    gids=np.array(groups)
    delta=np.array([r['delta'] for r in rows])
    means=np.array([np.mean(delta[gids==g]) for g in sorted(set(groups))])
    rng=np.random.default_rng(11471)
    samples=rng.choice(means,size=(10000,len(means))).mean(axis=1)
    return dict(pairs=len(rows),per_child=LIMIT,reference=BUDGET,base=aggregate('base'),trial=aggregate('trial'),
                improved=int(sum(delta<0)),worsened=int(sum(delta>0)),groups=len(means),
                mean_delta=float(means.mean()),interval95=np.quantile(samples,[.025,.975]).tolist(),
                changes=[r for r in rows if r['delta']])


if __name__=='__main__':
    work=Path(sys.argv[1])
    if sys.argv[2]=='--audit':
        print(json.dumps(audit(work,load(HERE/'searched.json')),indent=2))
    else:
        result=run(work,*map(Path,sys.argv[2:]))
        audit(work,result)
        print(json.dumps(result,separators=(',',':')))
