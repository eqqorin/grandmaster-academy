"""Check every projected opponent reply in the six selected optimistic lines."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import sys, json, chess.engine
from common import HERE, load, digest, require
from delay import search, check, configure
from deeper import spots, audit

REF = load(HERE/'verified.json')
SHORT = 240000
LONG = 1200000
SOURCE = HERE/'deeper.json'


def cases():
    audit(HERE, load(SOURCE))
    for (b, after, item) in spots(HERE):
        moves = [s.rsplit('...', 1)[-1] for s in item['compact']['pv'].split() if not s.endswith('.')]
        for i, san in enumerate(moves):
            if i % 2:
                yield b.copy(), dict(round=item['round'], initial=item['ply'], target=item['ply']+i,
                                     fen=b.fen(), predicted=san)
            b.push_san(san)
        require(b.fen()==after.fen())


def score(b, engine, predicted, budget):
    first = search(engine,b,budget)
    chosen = first['choice']
    data = [first]
    if chosen != predicted:
        data.extend(search(engine,b,budget,m) for m in [chosen,predicted])
    return data


def inspect(b, item, probes, n):
    for row in probes:
        check(b,row,n)
    best = probes[0]['choice']
    expect = item['predicted']
    if best == expect:
        require(len(probes)==1)
        return 0
    require([x['choice'] for x in probes]==[best,best,expect])
    return probes[1]['score']-probes[2]['score']


def run(ref):
    require(digest(ref)==REF['sha256'])
    def one(pair):
        b,item = pair
        with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=180) as engine:
            require(configure(engine,True)==REF['reference'])
            quick = score(b,engine,item['predicted'],SHORT)
            delta = inspect(b,item,quick,SHORT)
            deep = score(b,engine,item['predicted'],LONG) if delta>=100 else []
            return dict(position=item,quick=quick,deep=deep)
    with ThreadPoolExecutor(2) as pool:
        return dict(source=digest(SOURCE),reference=digest(ref),rows=list(pool.map(one,cases())))


def verify(v):
    require(v['source']==digest(SOURCE) and v['reference']==REF['sha256'])
    summary=[]
    for (b,item), row in zip(cases(),v['rows'],strict=True):
        require(row['position']==item)
        delta=inspect(b,item,row['quick'],SHORT)
        require(bool(row['deep'])==(delta>=100))
        if delta>=100:
            strong=inspect(b,item,row['deep'],LONG)
            move=row['deep'][0]['choice']
            m=b.parse_san(move)
            summary.append(dict(round=item['round'],start=item['initial'],turn=item['target'],
                                predicted=item['predicted'],alternative=move,quiet=not (b.is_capture(m) or b.gives_check(m)),
                                quick=delta,deep=strong,results=[x['score'] for x in row['deep']]))
    require(len(v['rows'])==24)
    return summary


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(verify(load(Path(sys.argv[2]))),indent=2))
    else:
        results=run(Path(sys.argv[1]))
        verify(results)
        print(json.dumps(results,indent=2))
