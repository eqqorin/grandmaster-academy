"""Use the exact previous game histories and cache forced reference scores by position."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import json,sys
import chess.engine
from sampling import HERE,Q,load,digest,require
import revisit
from revisit import check,search,configure,LIMIT

FILES=('revisit.json','castle/moves.json','castle/extra.json','contact/extra.json')


def cases():
    prior,base,*extra=[load(Q/name) for name in FILES]
    require(revisit.audit(prior)==load(Q/'confirmed.json'))
    require(base[0]['engine']=='firstpass' and base[0]['source']==digest(Q/FILES[0]))
    require(len(prior['rows'])==10)
    for (b,item),r,row,*blocks in zip(revisit.cases(),prior['rows'],base[0]['rows'],*extra,strict=True):
        require(item==r['item'] and row['game']==item['game'] and row['deep']==r['old'])
        check(b,row['plain'],item['nodes'])
        require(row['plain']['used']<=item['nodes'])
        cache={v['choice']:v['score'] for v in r['lines']}
        for block in blocks:
            require(block['game']==item['game'])
            for v in block['lines']:
                check(b,v,LIMIT)
                require(cache.get(v['choice'],v['score'])==v['score'])
                cache[v['choice']]=v['score']
        old=[row[k]['choice'] for k in ('plain','deep')]
        require(set(old)<=cache.keys())
        yield b,item,r['free']['choice'],old,cache


def missing(lines,cache):
    return sorted({v['choice'] for v in lines}-cache.keys())


def ids():
    return [load(HERE/'build.json')['uci'],load(Q/'verified.json')['sha256']]


def run(exe,ref):
    require([digest(exe),digest(ref)]==ids())
    inputs=list(cases())
    def worker(i):
        out=[]
        with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()),timeout=180) as cf, \
                chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=180) as sf:
            configure(cf)
            require(configure(sf,True)==load(Q/'verified.json')['reference'])
            for b,item,_,_,cache in inputs[i::3]:
                lines=[search(cf,b,n) for n in (item['nodes'],LIMIT)]
                forced=[search(sf,b,LIMIT,m) for m in missing(lines,cache)]
                out.append(dict(game=item['game'],lines=lines,extra=forced))
                print(item['game'],file=sys.stderr,flush=True)
        return out
    with ThreadPoolExecutor(max_workers=3) as pool:
        rows=[v for part in pool.map(worker,range(3)) for v in part]
    return dict(engines=ids(),inputs={k:digest(Q/k) for k in FILES},rows=sorted(rows,key=lambda v:v['game']))


def audit(data):
    require(data['inputs']=={k:digest(Q/k) for k in FILES} and data['engines']==ids())
    records={'logged':[],'deep':[]}
    for (b,item,ref,old,cache),row in zip(cases(),data['rows'],strict=True):
        require(row['game']==item['game'])
        for m,v in zip(missing(row['lines'],cache),row['extra'],strict=True):
            check(b,v,LIMIT)
            require(v['choice']==m)
            cache[m]=v['score']
        for bucket,a,line,n in zip(records.values(),old,row['lines'],(item['nodes'],LIMIT),strict=True):
            check(b,line,n)
            require(0<line['used']<=n)
            c=line['choice']
            raw=[cache[m] for m in (ref,a,c)]
            finite=all(abs(s)<4000 for s in raw)
            bucket.append(dict(game=item['game'],nodes=n,reference=ref,parent=a,trial=c,scores=raw,
                               old_gap=raw[0]-raw[1] if finite else None,
                               new_gap=raw[0]-raw[2] if finite else None,
                               gain=raw[2]-raw[1] if finite else None))
    def describe(rows):
        valid=[v for v in rows if v['gain'] is not None]
        return dict(changed=sum(v['trial']!=v['parent'] for v in rows),
                    excluded=[v['game'] for v in rows if v['gain'] is None],
                    improved=sum(v['gain']>0 for v in valid),worse=sum(v['gain']<0 for v in valid),
                    tied=sum(v['gain']==0 for v in valid),parent=sum(v['old_gap'] for v in valid),
                    trial=sum(v['new_gap'] for v in valid))
    return dict(extra=sum(len(v['extra']) for v in data['rows']),
                summary={k:describe(v) for k,v in records.items()},rows=records)


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        result=audit(load(HERE/'decisions.json'))
    else:
        result=run(*map(Path,sys.argv[1:]))
        audit(result)
    print(json.dumps(result,indent=2))
