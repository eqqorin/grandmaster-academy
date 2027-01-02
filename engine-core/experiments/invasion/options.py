"""Fill in previously unscored replies only, using the prior 1.2-million-node protocol."""
import sys,json
from pathlib import Path
import chess.engine
from retry import OLD, D, positions, digest, load, require, fresh
from replies import REF, LONG

ORIGINAL=OLD/'replies/scores.json'


def jobs():
    for (b,item),prior,current in zip(positions(),load(ORIGINAL),load(D/'choices.json'),strict=True):
        require(item['turn']==prior['target']==current['ply'] and item['round']==prior['round']==current['round'])
        extra=sorted({m for group in current['choices'] for m in group}-prior['scores'].keys())
        yield b,current,prior['scores'],extra


def measure(ref):
    require(digest(ref)==REF['sha256'])
    lines=[]
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=220) as engine:
        require(fresh.configure(engine,True)==REF['reference'])
        for b,item,_,extra in jobs():
            for m in extra:
                lines.append(dict(round=item['round'],ply=item['ply'],search=fresh.search(engine,b,LONG,m)))
    return dict(reference=digest(ref),prior=digest(ORIGINAL),current=digest(D/'choices.json'),lines=lines)


def audit(v):
    require(v['reference']==REF['sha256'] and v['prior']==digest(ORIGINAL) and v['current']==digest(D/'choices.json'))
    it=iter(v['lines'])
    rows=[]
    for b,info,scores,extra in jobs():
        for m in extra:
            record=next(it)
            require(record['round']==info['round'] and record['ply']==info['ply'])
            r=record['search']
            fresh.check(b,r,LONG)
            require(r['choice']==m)
            scores[m]=r['score']
        left,right=info['choices']
        rows.append(dict(**info,scores=scores,delta=[scores[y]-scores[x] for x,y in zip(left,right,strict=True)]))
    require(next(it,None) is None)
    return rows


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(audit(load(D/'extra.json')),indent=2))
    else:
        v=measure(Path(sys.argv[1]))
        audit(v)
        print(json.dumps(v,indent=2))
