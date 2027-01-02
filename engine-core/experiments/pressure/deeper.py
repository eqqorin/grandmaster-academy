"""Re-search every non-negative compact estimate facing a reference of -150 cp or worse."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
import sys,json,chess.engine
from fixed import cases,KEYS
from common import HERE,require,load,digest
from delay import configure,check,search

LONG=2400000
SHORT=240000

def spots(where):
    v=load(HERE/'fixed.json')
    require(v['engines']==KEYS and v['pgn']==digest(where/'pressure-external.pgn'))
    for (board,item),record in zip(cases(where),v['rows'],strict=True):
        require(record['item']==item)
        _,cf,sf=record['probes']
        if cf['score']<0 or sf['score']>-150:continue
        after=board.copy()
        for m in cf['pv'].split():
            if not m.endswith('.'):after.push_san(m.rsplit('...',1)[-1])
        require(after.ply()==board.ply()+8)
        yield board,after,dict(round=item['round'],ply=item['ply'],fen=board.fen(),
            compact=cf,reference=sf,after=after.fen())

def run(where,exes):
    require(list(map(digest,exes))==KEYS)
    def search_one(case):
        b,after,info=case
        with ExitStack() as stack:
            engines=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(x.resolve()),timeout=260)) for x in exes]
            for i,e in enumerate(engines):
                settings=configure(e,i==2)
                if i==2:require(settings==load(HERE.parent/'rookwins/verified.json')['reference'])
            deep=[search(e,b,LONG) for e in engines]
            leaf=search(engines[-1],after,SHORT)
            return dict(item=info,deep=deep,leaf=leaf)
    with ThreadPoolExecutor(2) as pool:
        return dict(source=digest(HERE/'fixed.json'),engines=KEYS,rows=list(pool.map(search_one,spots(where))))

def audit(where,v):
    require(v['source']==digest(HERE/'fixed.json') and v['engines']==KEYS)
    out=[]
    for (b,after,item),r in zip(spots(where),v['rows'],strict=True):
        require(r['item']==item and len(r['deep'])==3)
        for t in r['deep']:check(b,t,LONG)
        check(after,r['leaf'],SHORT)
        out.append(dict(round=item['round'],ply=item['ply'],before=[item[k]['score'] for k in ['compact','reference']],
            leaf=r['leaf']['score'],deeper=[x['score'] for x in r['deep']],moves=[x['choice'] for x in r['deep']]))
    return out

if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(audit(HERE,load(HERE/'deeper.json')),indent=2))
    else:
        path,*paths=map(Path,sys.argv[1:])
        evidence=run(path,paths)
        audit(path,evidence)
        print(json.dumps(evidence,indent=2))
