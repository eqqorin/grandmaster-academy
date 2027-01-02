from concurrent.futures import ThreadPoolExecutor
from fresh import positions,audit,D
from replies import REF,LONG
from common import load,require,digest
from delay import search,check,configure
import sys,json,chess.engine
from pathlib import Path

def jobs():
    original=load(D/'raw.json')
    rows=[r for r in original['rows'] if r['deep']]
    probes=audit(load(D/'fresh.json'))
    for (b,item),trial,record in zip(positions(),probes,rows,strict=True):
        existing={r['choice']:r['score'] for r in record['deep'][1:]}
        if len(record['deep'])==1:existing[record['deep'][0]['choice']]=record['deep'][0]['score']
        extra=sorted({m for group in trial['fresh'] for m in group}-existing.keys())
        yield b,item,existing,extra

def run(ref):
    require(digest(ref)==REF['sha256'])
    def calc(arg):
        b,item,_,move=arg
        with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=220) as engine:
            require(configure(engine,True)==REF['reference'])
            return dict(start=item['start'],turn=item['turn'],round=item['round'],search=search(engine,b,LONG,move))
    with ThreadPoolExecutor(2) as pool:
        res=list(pool.map(calc,((b,item,existing,m) for b,item,existing,extra in jobs() for m in extra)))
    return dict(reference=REF['sha256'],searches=digest(D/'fresh.json'),lines=res)

def verify(v):
    require(v['reference']==REF['sha256'] and v['searches']==digest(D/'fresh.json'))
    it=iter(v['lines'])
    verified=[]
    for b,item,scores,extra in jobs():
        for move in extra:
            r=next(it)
            require(all(item[k]==r[k] for k in ('start','turn','round')))
            info=r['search']
            check(b,info,LONG)
            require(info['choice']==move)
            scores[move]=info['score']
        verified.append(dict(round=item['round'],target=item['turn'],scores=scores))
    require(next(it,None) is None)
    return verified

if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(verify(load(D/'extra.json')),indent=2))
    else:
        records=run(Path(sys.argv[1]))
        verify(records)
        print(json.dumps(records,indent=2))
