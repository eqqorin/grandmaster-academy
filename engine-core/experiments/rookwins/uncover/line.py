from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import json,sys,chess.engine
from critical import HERE, load, require, digest, critical, configure, check, search

common='Bxg7 Rg8 Qxh7 O-O-O gxf3'
paths=[common+' '+x for x in ('Nxc5','f6','f6 Rg1','f6 Rg1 Nd4','Nxc5 Rg1 Ne5')]
prefixes=[' '.join(common.split()[:n]) for n in range(2,6)] + paths
row,b,_=critical()
def position(p):
    x=b.copy()
    for m in p.split(): x.push_san(m)
    return x
def run(job):
    i,exe=job
    sha=digest(exe)
    require(sha==load(HERE/'lock.json')['engines'][1+i])
    with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()),timeout=180) as e:
        settings=configure(e,bool(i))
        if i: require(settings==load(HERE/'verified.json')['reference'])
        rows=[]
        for p in prefixes:
            x=position(p)
            result=search(e,x,2400000)
            check(x,result,2400000)
            rows.append(dict(prefix=p,fen=x.fen(),white_cp=result['score']*(1 if x.turn else -1),result=result))
        restricted={}
        if i:
            x=position(common)
            for m in ('Nxc5','f6'):
                z=search(e,x,2400000,m)
                require(z['choice']==m)
                check(x,z,2400000)
                restricted[m]=z
        return dict(engine=sha,settings=settings,rows=rows,restricted=restricted)
def audit(value):
    require(value['source']==digest(HERE/'critical.json') and value['fen']==b.fen())
    for i,(data,sha) in enumerate(zip(value['engines'],load(HERE/'lock.json')['engines'][1:3],strict=True)):
        require(data['engine']==sha)
        require(data['settings']==(load(HERE/'verified.json')['reference'] if i else None))
        for p,v in zip(prefixes,data['rows'],strict=True):
            x=position(p)
            require(v['prefix']==p and v['fen']==x.fen())
            check(x,v['result'],2400000)
            require(v['white_cp']==v['result']['score']*(1 if x.turn else -1))
        require(sorted(data['restricted'])==(['Nxc5','f6'] if i else []))
        for m,r in data['restricted'].items():
            check(position(common),r,2400000)
            require(m==r['choice'])

if sys.argv[1]=='--audit':
    value=load(Path(__file__).resolve().parent/'lines.json')
else:
    with ThreadPoolExecutor(2) as pool:
        both=list(pool.map(run,enumerate(map(Path,sys.argv[1:]))))
    value=dict(source=digest(HERE/'critical.json'),fen=b.fen(),engines=both)
audit(value)
print(json.dumps(value,indent=2))
