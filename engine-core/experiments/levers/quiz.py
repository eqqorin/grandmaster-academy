"""Fresh tactical holdout. Each pass is scored against the unique WDL key."""
import json
import sys
from pathlib import Path
from hashlib import sha256
from collections import defaultdict
import chess.engine

from connected import HERE, diagram, require, digest, load
from keys import group
from decisions import configure

LIMITS=(4000,20000)


def sample(path):
    src=load(path/'keys.json')
    rows=[bytes.fromhex(x) for x in src['keys']]
    require(len(rows)==len(set(rows))==src['sample'])
    require(sha256(b''.join(rows)).hexdigest()==src['sample_sha256'])
    return rows


def run(d,exe):
    rows=sample(d)
    out={}
    with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()),timeout=120) as cf:
        configure(cf)
        for limit in LIMITS:
            answers=[]
            for row in rows:
                b,_,_=diagram(row)
                info=cf.analyse(b,chess.engine.Limit(nodes=limit),game=object())
                require(0 < info['nodes'] <= limit and info['depth']>0)
                replay=b.copy()
                for m in info['pv']:
                    require(replay.is_legal(m))
                    replay.push(m)
                answers.append([info['pv'][0].uci(),info['nodes'],info['depth']])
            out[str(limit)]=answers
    return dict(engine=digest(exe),source=digest(d/'keys.json'),attempts=out)


def score(d):
    rows=sample(d)
    engines=load(d/'screen.json')['engines']
    labels=['default','selected']+(['parent'] if len(engines)==4 else [])
    totals={}
    previous={}
    for name,h in zip(labels,engines[:2]+engines[3:],strict=True):
        results=load(d/('quiz-'+name+'.json'))
        require(results['source']==digest(d/'keys.json') and results['engine']==h)
        scores={}
        for n in LIMITS:
            total=0
            solved=set()
            bins=defaultdict(lambda:[0,0])
            for i,(r,(uci,nodes,depth)) in enumerate(zip(rows,results['attempts'][str(n)],strict=True)):
                b,key,_=diagram(r)
                require(0<nodes<=n and depth>0)
                hit=b.parse_uci(uci)==key
                if hit:
                    solved.add(i)
                bins[group(r)][0]+=int(hit)
                bins[group(r)][1]+=1
                total+=nodes
            if name=='default':
                previous[n]=solved
            scores[n]=dict(solved=len(solved),sample=len(rows),searched=total,by_class=dict(bins),
                           gains=sorted(solved-previous[n]),losses=sorted(previous[n]-solved))
        totals[name]=scores
    return totals


if __name__=='__main__':
    d=Path(sys.argv[1])
    value=score(d) if sys.argv[2]=='--audit' else run(d,Path(sys.argv[2]))
    print(json.dumps(value,separators=(',',':')))
