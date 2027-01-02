"""Check all repeat changes and reversals plus three established regression boards."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from pathlib import Path
import sys,json,chess.engine
from common import HERE,load,require,digest
from delay import configure,search,check

LIMITS=[10000,60000,240000,1200000]
N=480000

def examples():
    a,b=load(HERE/'bank.json')['budgets']
    changed=lambda x:set(x['lost']+x['gained'])
    keys=(changed(a)&changed(b)) | {'01x2C','00WoW','06O8q'}
    records=load(HERE.parents[2]/'assets/problems.json')
    items=[(k,chess.Board(fen),line[0],theme) for k,fen,line,_,theme,*_ in records if k in keys]
    require(len(items)==len(keys)==7)
    return items

def run(paths):
    require(list(map(digest,paths))==load(HERE/'lock.json')['engines'][:3])
    def measure(pair):
        key,b,m,theme=pair
        with ExitStack() as stack:
            e=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=240)) for p in paths]
            for i,s in enumerate(e):
                v=configure(s,i==2)
                if i==2:require(v==load(HERE.parent/'rookwins/verified.json')['reference'])
            lines=[[search(s,b,n) for n in LIMITS] for s in e[:2]]
            free=search(e[2],b,N)
            moves=sorted({b.san(b.parse_uci(m)),free['choice'],*(row['choice'] for group in lines for row in group)})
            forced=[search(e[2],b,N,san) for san in moves]
            return dict(key=key,solution=b.san(b.parse_uci(m)),theme=theme,lines=lines,free=free,forced=forced)
    with ThreadPoolExecutor(2) as pool:return list(pool.map(measure,examples()))

def audit(rows):
    out=[]
    for (k,b,m,theme),r in zip(examples(),rows,strict=True):
        sol=b.san(b.parse_uci(m))
        require(k==r['key'] and r['solution']==sol and theme==r['theme'])
        check(b,r['free'],N)
        for tag,group in zip(['parent','compact'],r['lines'],strict=True):
            for n,t in zip(LIMITS,group,strict=True):
                check(b,t,n)
                if n<=60000:
                    earlier=load(HERE/(tag+('-bank.json' if n==10000 else '-deep.json')))
                    require((k in earlier['hits'])==(t['choice']==sol))
        cmp=sorted({sol,r['free']['choice'],*(row['choice'] for group in r['lines'] for row in group)})
        for san,t in zip(cmp,r['forced'],strict=True):
            check(b,t,N)
            require(san==t['choice'])
        out.append(dict(key=k,theme=theme,answer=sol,reference=r['free']['choice'],
            control=[t['choice'] for t in r['lines'][0]],compact=[t['choice'] for t in r['lines'][1]],
            forced={t['choice']:t['score'] for t in r['forced']}))
    return out
if __name__=='__main__':
    if sys.argv[1]=='--audit':print(json.dumps(audit(load(HERE/'probes.json')),indent=2))
    else:
        rows=run(list(map(Path,sys.argv[1:])))
        audit(rows)
        print(json.dumps(rows,indent=2))
