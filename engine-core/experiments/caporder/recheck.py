"""Deep exploratory recheck. No selection on the new scores."""
from contextlib import ExitStack
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sys,json,chess.engine
from differences import positions,audit,HERE,load,check,search,digest,require,configure

LEVELS=(24000,600000)
N=2400000


def selected():
    raw=load(HERE/'deltas.json')
    stats=audit(raw)
    require(stats==load(HERE/'divergence.json'))
    for (b,item),row in zip(positions(),stats['changes'],strict=True):
        require(item['offset']==row['offset'])
        cp=row['delta_cp']
        if min(cp)>=30 or max(cp)<=-30:
            yield b,item,cp


def probe(files=None,data=None):
    a,c,s,_=load(HERE/'lock.json')['engines']
    engines=[s,a,c,load(HERE/'build.json')['native']]
    payload=dict(input=digest(HERE/'deltas.json'),plan=digest(HERE/'RECHECK.md'),engines=engines)
    if files:require(list(map(digest,files))==engines)
    def one(pair):
        i,(b,item,cp)=pair
        original=[item['parent'],item['trial']]
        with ExitStack() as stack:
            if files:
                ref,*players=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=300)) for p in files]
                require(configure(ref,True)==load(HERE/'verified.json')['reference'])
                for e in players:configure(e)
                queries=[[search(e,b,n) for e in players] for n in LEVELS]
                free=search(ref,b,N)
            else:
                source=data['cases'][i]
                queries,free=source['queries'],source['free']
            for n,answers in zip(LEVELS,queries,strict=True):
                require(len(answers)==3)
                for x in answers:
                    check(b,x,n)
                    require(0<x['used']<=n)
            check(b,free,N)
            picks=[[r['choice'] for r in group] for group in queries]
            options=sorted(set(original+picks[0]+picks[1]+[free['choice']]))
            forced=[search(ref,b,N,m) for m in options] if files else source['forced']
            for m,r in zip(options,forced,strict=True):
                check(b,r,N)
                require(m==r['choice'])
            scores={r['choice']:r['score'] for r in forced}
            base,trial=original
            raw=dict(item=item,queries=queries,free=free,forced=forced)
            result=dict(offset=item['offset'],original=original,repeated=picks[0][:2]==original,
                        before=cp,after=scores[trial]-scores[base],choices=picks,
                        reference=free['choice'],scores=scores)
            if files:print(item['offset'],file=sys.stderr,flush=True)
            return raw,result
    jobs=list(enumerate(selected()))
    require(len(jobs)==7)
    if files:
        with ThreadPoolExecutor(3) as pool:rows=list(pool.map(one,jobs))
    else:
        rows=list(map(one,jobs))
    payload['cases']=[r for r,_ in rows]
    if not files:require(payload==data)
    return payload,[s for _,s in rows]


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        result=probe(data=load(HERE/'large.json'))[1]
    else:
        result=probe(list(map(Path,sys.argv[1:])))[0]
    print(json.dumps(result,indent=2))
