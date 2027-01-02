"""Paired, cold, fixed-node retest. Recheck every changed answer with python-chess Syzygy."""
from collections import Counter,defaultdict
from pathlib import Path
import json
import sys
import chess.engine
import chess.syzygy

from promotion import HERE, digest, load, require, keys, diagram
sys.path.insert(0,str(HERE.parents[1]/'scripts'))
from gauntlet import configure

NODES=12000
SOURCE=digest(HERE/'keys.json')


def inputs():
    for k in load(HERE/'keys.json')['keys']:
        row=bytes.fromhex(k)
        b,best,wdl=diagram(row)
        yield k,keys.group(row),b,best,wdl


def run(path):
    rows=[]
    with chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=180) as e:
        configure(e)
        for _,_,b,_,_ in inputs():
            line=e.analyse(b,chess.engine.Limit(nodes=NODES),game=object())
            rows.append([line['nodes'],line['depth'],line['score'].relative.score(mate_score=32000),
                         ' '.join(m.uci() for m in line['pv'][:8])])
    return dict(keys=SOURCE,nodes=NODES,engine=digest(path),rows=rows)


def validate(b,line):
    n,d,_,pv=line
    require(0<n<=NODES and d>=1 and pv)
    p=b.copy()
    seq=[p.push_uci(m) for m in pv.split()]
    return seq[0]


def audit(tables,label="trial",dataset=""):
    prefix=dataset+'-' if dataset else ''
    a,c=[load(HERE/(prefix+s+'.json')) for s in ('parent',label)]
    for d in (a,c):
        require(d['keys']==SOURCE and d['nodes']==NODES)
    require(a['engine']=='9cdf2e90306aa3630e4a002538e3ffaa64c524a463c8698ccf668ede7b962ec6')
    require(c['engine']!=a['engine'])
    totals=Counter()
    groups=defaultdict(Counter)
    changed=[]
    with chess.syzygy.open_tablebase(str(tables)) as tb:
        for (k,g,b,best,wdl),x,y in zip(inputs(),a['rows'],c['rows'],strict=True):
            before,after=validate(b,x),validate(b,y)
            s=Counter(positions=1,parent=int(before==best),trial=int(after==best),
                      gains=int(before!=best and after==best),losses=int(before==best and after!=best),
                      changes=int(before!=after))
            totals.update(s)
            groups[g].update(s)
            if before!=after:
                values={}
                for move in b.legal_moves:
                    p=b.copy()
                    p.push(move)
                    values[move]=-tb.probe_wdl(p)
                require(max(values.values())==wdl==values[best] and list(values.values()).count(wdl)==1)
                changed.append(dict(key=k,fen=b.fen(),best=b.san(best),before=b.san(before),
                                    after=b.san(after),wdl=[values[m] for m in (before,after)]))
    require(totals['positions']==(768 if dataset else load(HERE/'keys.json')['sample']))
    return dict(all=totals,groups=dict(sorted(groups.items())),changes=changed)


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(audit(Path(sys.argv[2])),indent=2))
    elif sys.argv[1]=='--wasm':
        print(json.dumps([b.fen() for _,_,b,_,_ in inputs()]))
    else:
        print(json.dumps(run(Path(sys.argv[1])),separators=(',',':')))
