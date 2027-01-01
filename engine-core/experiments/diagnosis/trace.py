"""Fresh searches from actual positions with identical game histories."""
import json,sys,chess.engine
from pathlib import Path
from threading import local
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from start import here, digest, configure, require
sys.path.insert(0,str(here.parent/'initiative'))
from review import analyze
ids=json.loads((here/'builds.json').read_text())
proof=json.loads((here.parent/'exchanges/verified.json').read_text())['reference']
worker=local()

def setup(stack,sf,rel):
    worker.sf,worker.rel=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(
        str(p.resolve()),timeout=180)) for p in (sf,rel)]
    require(configure(worker.sf,True)==proof)
    configure(worker.rel)

def tasks(where,names):
    for tag in names:
        path=where/(tag+'.jsonl')
        if tag=='start':
            for row in map(json.loads,path.read_text().splitlines()):
                require(row['hashes']==[ids['direct'],ids['reference']] and row['reference']==proof)
                yield tag,0,row['ms'],'',row['game']
            continue
        header,*rows,summary=map(json.loads,path.read_text().splitlines())
        require(header['engine_sha256']==[ids['direct'],ids['reference']] and summary['complete'])
        if where!=here:
            require(digest(path)==json.loads(path.with_suffix('.json').read_text())[tag]['log_sha256'])
        for row in rows:
            require(row['reference']==proof)
            for g in row['games']:
                yield tag,row['index']+1,header['ms'],row['opening'],g

def trace(task):
    tag,index,ms,opening,g=task
    b=chess.Board()
    for token in opening.split():
        b.push_uci(token)
    side=chess.WHITE if g['white']==0 else chess.BLACK
    checks=[]
    moves=g['moves'].split()
    for i,token in enumerate(moves):
        if b.ply()%8==0 or b.ply()==40:
            if b.ply()>64:break
            row=analyze(worker.sf,b,300000)
            checks.append(dict(fullmove=b.ply()//2,cp=row['score'] if side else -row['score'],
                               reference=row['san'],depth=row['depth'],fen=b.fen()))
        if b.turn==side and b.ply()%8 in (0,1) and b.ply()<=65:
            n,d=g['search'][i]
            if n and d:
                retry=analyze(worker.rel,b,n)
                checks[-1].update(crown=retry['score'],move=b.san(b.parse_uci(token)),depth_cf=d,
                                  reproduced=retry['move']==token and d==retry['depth'],nodes=n)
        b.push_uci(token)
    return dict(match=tag,round=index,white=side,ms=ms,checks=checks,score=g['score'],plies=len(moves)+len(opening.split()))

if __name__=='__main__':
    sf,rel=map(Path,sys.argv[1:3])
    require([digest(sf),digest(rel)]==[ids['reference'],ids['direct']])
    base=here.parent/'exchanges' if len(sys.argv)==3 else here
    names=['direct-external','direct-longer'] if base!=here else sys.argv[3:]
    with ExitStack() as stack, ThreadPoolExecutor(max_workers=2,initializer=setup,initargs=(stack,sf,rel)) as pool:
        for record in pool.map(trace,tasks(base,names)):
            print(json.dumps(record,separators=(',',':')),flush=True)
