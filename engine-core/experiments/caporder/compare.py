"""All starting positions, one vote each, including unchanged choices."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from pathlib import Path
from statistics import mean,median
import sys,json,chess.engine
from matchup import HERE,SCRIPTS,BOOK,SCHEDULE,load,digest,require
from delay import search,check,configure
sys.path.insert(0,str(SCRIPTS))
from gauntlet import suite

N=150000
BUDGETS=(240000,1200000)


def book():
    require(digest(BOOK)==load(HERE/'lock.json')['book'])
    played=[]
    for tag,start,n,_ in SCHEDULE:
        path=HERE/(tag+'.jsonl')
        require(digest(path)==load(HERE/'matches.json')[tag]['log_sha256'])
        header,*pairs,end=map(json.loads,path.read_text().splitlines())
        require(header['offset']==start and len(pairs)==n and end['complete'])
        played.extend(pairs)
    for (i,b),row in zip(suite(40,24,BOOK),played,strict=True):
        require(b.turn and i==row['index'] and b.ply()==16)
        require(' '.join(m.uci() for m in b.move_stack)==row['opening'])
        yield i,b


def identity():
    c,t,r,_=load(HERE/'lock.json')['engines']
    return dict(plan=digest(HERE/'OPENING-TEST.md'),book=digest(BOOK),budget=N,
                engines=[r,c,t,load(HERE/'build.json')['native']])


def run(paths):
    out=identity()
    require([digest(p) for p in paths]==out['engines'])
    def group(items):
        result=[]
        with ExitStack() as stack:
            ref,*players=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=240))
                          for p in paths]
            require(configure(ref,True)==load(HERE/'verified.json')['reference'])
            for eng in players:configure(eng)
            for i,b in items:
                picks=[search(eng,b,N) for eng in players]
                labels=sorted({q['choice'] for q in picks})
                probes=[[search(ref,b,m,k) for k in labels] for m in BUDGETS]
                result.append(dict(index=i,picks=picks,forced=probes))
                print(i,file=sys.stderr,flush=True)
        return result
    jobs=list(book())
    require(len(jobs)==24)
    with ThreadPoolExecutor(3) as pool:
        groups=list(pool.map(group,[jobs[i::3] for i in range(3)]))
    out['rows']=sorted(sum(groups,[]),key=lambda row:row['index'])
    return out


def audit(data):
    require({k:v for k,v in data.items() if k!='rows'}==identity())
    details=[]
    for (i,b),row in zip(book(),data['rows'],strict=True):
        require(i==row['index'] and len(row['picks'])==3)
        for result in row['picks']:
            check(b,result,N)
            require(0<result['used']<=N)
        names=[v['choice'] for v in row['picks']]
        cp=[]
        for budget,group in zip(BUDGETS,row['forced'],strict=True):
            require([s['choice'] for s in group]==sorted(set(names)))
            for r in group:check(b,r,budget)
            scores={r['choice']:r['score'] for r in group}
            cp.append([scores[m] for m in names])
        details.append(dict(index=i,picks=names,depths=[r['depth'] for r in row['picks']],scores=cp))
    require(len(details)==24)
    def summary(j):
        values=[[s[j]-s[0] for s in row['scores']] for row in details]
        def stats(v):
            return dict(mean=round(mean(v),3),median=median(v),positive=sum(x>0 for x in v),
                        negative=sum(x<0 for x in v),zero=v.count(0))
        return dict(changed=sum(r['picks'][j]!=r['picks'][0] for r in details),
                    shallow=stats([q[0] for q in values]),deep=stats([q[1] for q in values]),
                    gained=[r['index'] for r,v in zip(details,values,strict=True) if min(v)>=30],
                    lost=[r['index'] for r,v in zip(details,values,strict=True) if max(v)<=-30])
    return dict(capture=summary(1),interior=summary(2),details=details)


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        payload=audit(load(HERE/'runs.json'))
    else:
        payload=run(list(map(Path,sys.argv[1:])))
        audit(payload)
    print(json.dumps(payload,separators=(',',':')) if 'rows' in payload else json.dumps(payload,indent=2))
