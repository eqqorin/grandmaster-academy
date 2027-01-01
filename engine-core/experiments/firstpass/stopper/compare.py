"""Reuse only identical forced reference searches on the archived boards."""
from scan import selected,configure,check,require,search,digest,load,DATA,HERE,LIMIT
import chess.engine,json,sys
from pathlib import Path
from statistics import median


def baseline(case):
    b=chess.Board()
    for uci in case['line'].split():
        b.push_uci(uci)
    require(b.fen()==case['fen'])
    return b


def run(exe,ref):
    past=load(HERE/'scan.json')
    key=load(DATA/'deep.json')[0]
    require(digest(ref)==load(DATA/'screen.json')['engines'][2])
    require(digest(exe)!=load(DATA/'screen.json')['engines'][1])
    source=next(x for x in load(HERE/'census.json')['rows'] if x['fen']==key['case']['fen'])
    require(source['block']=='h5' and source['rd']==14)
    root=baseline(source)
    records=[]
    with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()),timeout=180) as cf, \
            chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=180) as sf:
        configure(cf)
        require(configure(sf,True)==load(DATA/'verified.json')['reference'])
        levels=[search(cf,root,n) for n in (12000,150000,600000,2400000)]
        for line,n in zip(levels,(12000,150000,600000,2400000),strict=True):
            check(root,line,n)
        print([s['choice'] for s in levels],file=sys.stderr,flush=True)
        for i,((case,b),row) in enumerate(zip(selected(),past,strict=True)):
            require(row['case']==case)
            a=search(cf,b,LIMIT)
            check(b,a,LIMIT)
            forced={v['choice']:v for v in row['forced']}
            for prev in [row['cf'],row['sf'],*row['forced']]:
                check(b,prev,LIMIT)
            old=row['cf']['choice']
            new=a['choice']
            if new not in forced:
                forced[new]=search(sf,b,LIMIT,new)
            check(b,forced[new],LIMIT)
            require(forced[new]['choice']==new)
            records.append(dict(index=i,trial=a,forced=forced[new],before=old,after=new,
                            change=forced[new]['score']-forced[old]['score']))
            print(i+1,file=sys.stderr,flush=True)
    delta=[r['change'] for r in records]
    return dict(parent=digest(HERE/'scan.json'),engine=digest(exe),cases=len(records),
                changed=sum(r['before']!=r['after'] for r in records),gain=sum(d>0 for d in delta),
                lost=sum(d<0 for d in delta),total=sum(delta),median=median(delta),
                diagnostic=levels,records=records)


if __name__=='__main__':
    print(json.dumps(run(*map(Path,sys.argv[1:])),indent=2))
