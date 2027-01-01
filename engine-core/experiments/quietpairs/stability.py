"""Extra diagnostic for label stability. Never used for fitting or candidate selection."""
from pathlib import Path
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from functools import partial
import sys,json
import chess.engine
import numpy as np
from examples import HERE,OLD,load,digest,require,hashed
from fit import export,report,errors
from teacher import boards,data
from diagnostic import configure,check,search

BUDGET=150000
WORKERS=4


def sample(work):
    labels=load(HERE/'labels.json')
    require(digest(work/'kept.jsonl')==labels['kept'])
    items=defaultdict(list)
    for line in (work/'kept.jsonl').read_text().splitlines():
        r=json.loads(line)
        if r[1]=='test':
            items[r[2]].append(r)
    require(len(items)==labels['groups']['test'])
    return [r for g in sorted(items) for r in
            sorted(items[g],key=lambda row:hashed('long '+str(row[0])))[:3]]


def collect(ref,tasks):
    expected=load(OLD/'verified.json')
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=120) as sf:
        require(configure(sf,True)==expected['reference'])
        sf.configure({'Hash':1})
        output=[]
        for row in tasks:
            output.append(dict(id=row[0],lines=[search(sf,b,BUDGET) for b in boards(row[1])]))
    return output


def run(work,ref):
    require(digest(ref)==load(OLD/'verified.json')['sha256'])
    require(load(HERE/'selection.json')['weights']==digest(HERE/'weights.rs'))
    source,_=data(work)
    chosen=sample(work)
    tasks=[(r[0],source[r[0]]) for r in chosen]
    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        records={x['id']:x for part in pool.map(partial(collect,ref),[tasks[i::WORKERS] for i in range(WORKERS)])
                 for x in part}
    require(len(records)==len(chosen))
    return dict(sha=digest(ref),locked=digest(HERE/'selection.json'),labels=digest(HERE/'labels.json'),
                rows=[records[r[0]] for r in chosen])


def audit(work,record):
    require(record['sha']==load(OLD/'verified.json')['sha256'])
    require(record['locked']==digest(HERE/'selection.json') and record['labels']==digest(HERE/'labels.json'))
    chosen=sample(work)
    source,_=data(work)
    targets=[]
    for r,x in zip(chosen,record['rows'],strict=True):
        require(r[0]==x['id'] and r[1]=='test')
        q=source[x['id']]
        require(q[:2]==r[1:3])
        for b,fen,line in zip(boards(q),r[3],x['lines'],strict=True):
            require(b.fen()==fen)
            check(b,line,BUDGET)
        targets.append([line['score']-15 for line in x['lines']])
    targets=np.array(targets,dtype=np.int64)
    quick=np.array([r[4] for r in chosen],dtype=np.int64)
    def scores(exe,sha):
        require(digest(exe)==sha)
        return export(work,exe,chosen)[1][:,2].reshape((-1,2)).astype(np.int64)
    parent=scores(work/'ordinary',load(HERE/'selection.json')['input'])
    trial=scores(work/'trial/target/release/coefficients',load(HERE/'comparison.json')['probe'])
    delta=errors(targets,trial)-errors(targets,parent)
    keys=np.array([r[2] for r in chosen])
    means=np.array([np.mean(delta[keys==g]) for g in sorted(set(keys))])
    boot=np.random.default_rng(40118).choice(means,size=(10000,len(means))).mean(axis=1)
    return dict(budget=BUDGET,n=len(chosen),positions=targets.size,max_abs=int(np.max(abs(targets))),
                quick_vs_long=report(targets,quick),old=report(targets,parent),trial=report(targets,trial),
                opening_groups=len(means),improved=int(sum(means<0)),worsened=int(sum(means>0)),
                mean_delta=float(np.mean(means)),interval95=np.quantile(boot,[.025,.975]).tolist())


if __name__=='__main__':
    work=Path(sys.argv[1])
    if sys.argv[2]=='--audit':
        print(json.dumps(audit(work,load(HERE/'deep.json')),indent=2))
    else:
        print(json.dumps(run(work,Path(sys.argv[2])),separators=(',',':')))
