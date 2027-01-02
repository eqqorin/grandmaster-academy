"""Cross-check earlier decisions with fresh candidate searches and only new reference replies."""
from pathlib import Path
import sys
import json
import chess.engine
from examples import HERE, OLD, digest, load, require

sys.path.insert(0,str(OLD))
from starts import starts, check, configure, search, REF, BUDGETS, audit


def inputs():
    earlier=load(OLD/'starts.json')
    require(audit(earlier)==load(OLD/'opening.json'))
    for (b,item),row in zip(starts(),earlier,strict=True):
        require(row['item']==item)
        yield b,row


def new(row,lines):
    return sorted({line['choice'] for line in lines}-{s['choice'] for s in row['forced']})


def run(exe,ref):
    require(digest(exe)==load(HERE/'build.json')['uci'])
    require(digest(ref)==load(OLD/'verified.json')['sha256'])
    decisions=[]
    with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()),timeout=180) as cf, \
            chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=180) as sf:
        configure(cf)
        require(configure(sf,True)==load(OLD/'verified.json')['reference'])
        for b,row in inputs():
            lines=[search(cf,b,n) for n in BUDGETS]
            extra=[search(sf,b,REF,m) for m in new(row,lines)]
            decisions.append(dict(item=row['item'],lines=lines,extra=extra))
            print(len(decisions),file=sys.stderr,flush=True)
    return dict(source=digest(OLD/'starts.json'),engines=[digest(exe),digest(ref)],rows=decisions)


def verify(data):
    require(data['source']==digest(OLD/'starts.json'))
    require(data['engines']==[load(HERE/'build.json')['uci'],load(OLD/'verified.json')['sha256']])
    results=[[] for _ in BUDGETS]
    for (b,row),case in zip(inputs(),data['rows'],strict=True):
        item=row['item']
        require(item==case['item'])
        for m,score in zip(new(row,case['lines']),case['extra'],strict=True):
            check(b,score,REF)
            require(score['choice']==m)
        scores={s['choice']:s['score'] for s in row['forced']+case['extra']}
        free=row['free']['choice']
        for r,base,line,n in zip(results,row['lines'],case['lines'],BUDGETS,strict=True):
            check(b,line,n)
            require(0<line['used']<=n)
            a,c=base['choice'],line['choice']
            r.append(dict(rd=item['rd'],ply=item['ply'],reference=free,old=a,trial=c,
                          old_gap=scores[free]-scores[a],trial_gap=scores[free]-scores[c],
                          gain=scores[c]-scores[a]))
    def metrics(rows,n):
        require(len(rows)==48)
        def describe(k):
            gaps=[r[k+'_gap'] for r in rows]
            return dict(match=sum(r[k]==r['reference'] for r in rows),sum_gap=sum(gaps),
                        at_least_75=sum(v>=75 for v in gaps),max_gap=max(gaps))
        return dict(nodes=n,old=describe('old'),trial=describe('trial'),
                    improved=sum(r['gain']>0 for r in rows),worse=sum(r['gain']<0 for r in rows),
                    changes=[r for r in rows if r['trial']!=r['old']])
    return dict(extra=sum(len(r['extra']) for r in data['rows']),
                results=[metrics(r,n) for r,n in zip(results,BUDGETS,strict=True)])


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(verify(load(HERE/'diagnostic.json')),indent=2))
    else:
        data=run(*map(Path,sys.argv[1:]))
        verify(data)
        print(json.dumps(data,separators=(',',':')))
