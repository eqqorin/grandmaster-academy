"""Score the first move on which color-reversed games left their common history."""
from pathlib import Path
import sys,json,chess.engine
from concurrent.futures import ThreadPoolExecutor
from threading import local
from contextlib import ExitStack
from statistics import median
from verify import require,here,hashes,digest,book
from review import analyze,configure


def first(row):
    games=sorted(row['games'],key=lambda g:g['white'])
    require([g['white'] for g in games]==[0,1])
    b=chess.Board()
    for m in row['opening'].split():
        b.push_uci(m)
    for i,(a,c) in enumerate(zip(*(g['moves'].split() for g in games))):
        if a!=c:
            pair=[(g['search'][i],m) for g,m in zip(games,[a,c])]
            if not b.turn:
                pair.reverse()
            return b,pair
        b.push_uci(a)
    require(games[0]['moves']==games[1]['moves'])
    return b,None


worker=local()


def start(paths,stack):
    worker.engines=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=180)) for p in paths]
    require(configure(worker.engines[2],True)==json.loads((here.parent/'twopawns/verified.json').read_text())['reference'])


def inspect(task):
    engines=worker.engines
    row,n=task
    b,pair=first(row)
    if not pair:
        return dict(round=row['index']+1)
    searches=[]
    scores=[]
    for engine,((nodes,depth),token) in zip(engines[:2],pair):
        require(0<nodes<=12000)
        game_move=b.parse_uci(token)
        choice=analyze(engine,b,12000)
        require(choice['move']==token and choice['depth']==depth and choice['nodes']==nodes)
        searches.append(choice)
        scores.append(analyze(engines[2],b,n,game_move))
    if n>100000:
        return dict(scores=scores,delta=scores[0]['score']-scores[1]['score'],
                    retry=[analyze(e,b,48000) for e in engines[:2]])
    return dict(round=row['index']+1,ply=b.ply()+1,fen=b.fen(),searches=searches,scores=scores,
                delta=scores[0]['score']-scores[1]['score'])


if __name__=='__main__':
    tag=sys.argv[1]
    paths=list(map(Path,sys.argv[2:]))
    require(list(map(digest,paths))==[hashes[tag],hashes['previous'],hashes['reference']])
    header,*pairs,summary=map(json.loads,(here/(tag+'-parent.jsonl')).read_text().splitlines())
    require(header['book_sha256']==digest(book)==hashes['book'] and summary['complete'])
    require(header['engine_sha256']==list(map(digest,paths[:2])) and header['nodes']==12000)
    require(len(pairs)==(32 if tag=='history' else 64))
    lookup={pair['index']+1:pair for pair in pairs}
    with ExitStack() as group, ThreadPoolExecutor(max_workers=3,initializer=start,initargs=(paths,group)) as pool:
        decisions=list(pool.map(inspect,[(r,100000) for r in pairs]))
        choices=[r for r in decisions if 'delta' in r]
        ranked=sorted(choices,key=lambda r:r['delta'])
        extremes=ranked[:5]+ranked[-5:]
        for r,v in zip(extremes,pool.map(inspect,[(lookup[d['round']],600000) for d in extremes])):
            r['deeper']=v
    delta=[r['delta'] for r in choices]
    print(json.dumps(dict(identical=[r['round'] for r in decisions if 'delta' not in r],
                          positive=sum(v>0 for v in delta),negative=sum(v<0 for v in delta),
                          equal=delta.count(0),median=median(delta),
                          first_differences=choices),indent=2))
