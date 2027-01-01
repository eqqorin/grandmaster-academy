"""At the seven flagged replies, give each engine a fresh search from the original history."""
from replies import cases, verify
from common import load, digest, HERE, require
from delay import search, configure, check
from pathlib import Path
import sys,json, chess.engine
from concurrent.futures import ThreadPoolExecutor

D=Path(__file__).resolve().parent
PATH=D/'raw.json'
LEVELS=(150000,600000)
ENGINES=load(HERE/'lock.json')['engines'][:2]+['44acea930ec4210a437c16878630a481712e27c4084785116a8addeb7faf2150']


def positions():
    raw=load(PATH)
    selected=iter(verify(raw))
    for (b,info),row in zip(cases(),raw['rows'],strict=True):
        if not row['deep']:continue
        item=next(selected)
        require(item['turn']==info['target'] and item['round']==info['round'] and item['start']==info['initial'])
        yield b,item
    require(next(selected,None) is None)


def run(paths):
    require(list(map(digest,paths))==ENGINES)
    def probe(path):
        rows=[]
        with chess.engine.SimpleEngine.popen_uci(str(path.resolve()), timeout=240) as cf:
            configure(cf)
            for b,item in positions():
                rows.append([search(cf,b,n) for n in LEVELS])
        return rows
    with ThreadPoolExecutor(3) as pool:
        results=list(pool.map(probe,paths))
    return dict(inputs=digest(PATH),engines=ENGINES,rows=results)


def audit(v):
    require(v['engines']==ENGINES and v['inputs']==digest(PATH) and len(v['rows'])==3)
    out=[]
    for (b,item),*probes in zip(positions(),*v['rows'],strict=True):
        scores=[]
        for engine in probes:
            for n,r in zip(LEVELS,engine,strict=True):check(b,r,n)
            scores.append([r['choice'] for r in engine])
        out.append(dict(round=item['round'],ply=item['turn'],forecast=item['predicted'],
                        reference=item['alternative'],gap=item['deep'],fresh=scores))
    return out


if __name__=='__main__':
    if sys.argv[1]=='--audit':print(json.dumps(audit(load(D/'fresh.json')),indent=2))
    else:
        v=run(list(map(Path,sys.argv[1:])))
        audit(v)
        print(json.dumps(v,indent=2))
