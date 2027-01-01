"""Compare both evaluators with Crownforge to move, exactly the same previous moves."""
from trace import *
def compare(task):
    tag,index,ms,opening,g=task
    b=chess.Board()
    for token in opening.split():
        b.push_uci(token)
    side=g['white']==0
    rows=[]
    for i,token in enumerate(g['moves'].split()):
        if b.ply()>=50:
            break
        if b.turn==side and b.ply()//2 in (8,12,16,20,24):
            n,d=g['search'][i]
            a=analyze(worker.rel,b,n)
            require(a['move']==token and a['depth']==d)
            before=analyze(worker.sf,b,300000)
            material=sum(v*(len(b.pieces(j,side))-len(b.pieces(j,not side))) for j,v in enumerate([1,3,3,5,9],1))
            rows.append(dict(after=b.ply()//2,fen=b.fen(),material=material,us=a,reference=before))
        b.push_uci(token)
    return dict(match=tag,round=index,white=side,ms=ms,checks=rows)

if __name__=='__main__':
    sf,rel=map(Path,sys.argv[1:])
    require([digest(sf),digest(rel)]==[ids['reference'],ids['direct']])
    games=tasks(here.parent/'exchanges',['direct-external','direct-longer'])
    with ExitStack() as stack, ThreadPoolExecutor(max_workers=2,initializer=setup,initargs=(stack,sf,rel)) as pool:
        for record in pool.map(compare,games):
            print(json.dumps(record,separators=(',',':')),flush=True)
