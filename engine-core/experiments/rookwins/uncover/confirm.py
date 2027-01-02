"""Confirm every initial absolute swing of 100 cp or more."""
import json,sys
from pathlib import Path
from contextlib import ExitStack
from concurrent.futures import ThreadPoolExecutor
from pilot import STUDY,BASE,suite,load,require,digest,session,probe,check,LIMITS
N=2400000

def cases():
    data=load(STUDY/'sample.json')
    for (case,b),row in zip(suite(),data['rows'],strict=True):
        require(row['case']==case)
        for budget,pair in zip(LIMITS,row['tested'],strict=True):
            moves=[v['choice'] for v in pair]
            if moves[0]==moves[1]:
                continue
            a,c=[row['forced'][m]['score'] for m in moves]
            if abs(c-a)>=100:
                yield b,dict(case=case,budget=budget,moves=moves,initial=c-a)

def recheck(exe):
    require(digest(exe)==BASE[2])
    def compare(q):
        b,info=q
        with ExitStack() as stack:
            sf=session(stack,exe,True)
            results=[probe(sf,b,N,m) for m in info['moves']]
            return dict(**info,results=results,delta=results[1]['score']-results[0]['score'])
    with ThreadPoolExecutor(3) as pool:
        rows=list(pool.map(compare,cases()))
    return dict(source=digest(STUDY/'sample.json'),reference=BASE[2],rows=rows)

def audit(value):
    require(value['source']==digest(STUDY/'sample.json') and value['reference']==BASE[2])
    for (b,info),r in zip(cases(),value['rows'],strict=True):
        require(all(r[k]==v for k,v in info.items()))
        for m,v in zip(info['moves'],r['results'],strict=True):
            check(b,v,N)
            require(v['choice']==m and abs(v['score'])<4000)
        require(r['delta']==r['results'][1]['score']-r['results'][0]['score'])

data=load(STUDY/'confirmed.json') if sys.argv[1]=='--audit' else recheck(Path(sys.argv[1]))
audit(data)
print(json.dumps(data,indent=2))
