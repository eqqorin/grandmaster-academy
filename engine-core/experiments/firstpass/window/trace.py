"""Compare the two diagnostic searches with three root LMR caps."""
from pathlib import Path
import json,sys,os
import chess,chess.pgn,chess.engine
ROOT=Path("engine-core/experiments/firstpass").resolve()
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
from delay import check,require,load,search,digest,configure
from deep import LIMIT,selection


def trace(path,mode,b,case,ref):
    binary=HERE/'trial/target/release/uci'
    with path.open('x') as f, chess.engine.SimpleEngine.popen_uci(
          str(binary),stderr=f,timeout=90,env=dict(os.environ,CROWN_ROOT=mode)) as uci:
        configure(uci)
        data=search(uci,b,LIMIT)
        check(b,data,LIMIT)
        require(data['used']==LIMIT)
    if mode=='base':
        require(data==ref['cf'])
    results=[]
    move=b.parse_san(ref['sf']['choice'])
    for line in path.read_text().splitlines():
        depth,rank,fr,to,priority,a,beta,r,scout,repeat,value=map(int,line.split())
        if fr==move.from_square and to==move.to_square:
            results.append([depth,rank,priority,a,beta,r,scout,repeat,value])
    require(results)
    return dict(test=case['rd'],mode=mode,run=data,reference=ref['sf']['choice'],
                raw=digest(path),traces=results)


def run():
    m=load(ROOT/'deep.json')
    for (b,case,x),ref in zip(selection(),m,strict=True):
        require(case==ref['case'])
        for mode in ['base','one','off']:
            dest=HERE/(str(case['rd'])+'-'+mode+'.txt')
            v=trace(dest,mode,b,case,ref)
            print(case['rd'],mode,v['run']['depth'],v['run']['choice'],v['traces'][-2:],file=sys.stderr,flush=True)
            yield v


if __name__=='__main__':
    print(json.dumps(dict(driver=digest(HERE/'trial/target/release/uci'),results=list(run())),indent=2))
