"""Look more closely at the largest confirmed difference in the draw."""
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import chess.engine
from build import HERE,digest,load,require
from round import source,TAG,configure,search,check

LIMIT=8000000
BUDGETS=(12000,150000,600000,2400000,LIMIT)


def position():
    data=load(HERE/'round.json')
    row=max(data['review'],key=lambda x:x['free']['score']-x['forced']['score'])
    require((row['ply'],row['played'],row['free']['choice'])==(63,'Rb6','Ra4'))
    g=source(HERE/(TAG+'.pgn'))
    b=g.board()
    for m in list(g.mainline_moves())[:62]:
        b.push(m)
    require(b.fen()==row['fen'])
    require(b.san(list(g.mainline_moves())[62])==row['played'])
    return b


def run(trial,ref):
    hashes=load(HERE/'lock.json')['engines'][1:3]
    require([digest(trial),digest(ref)]==hashes)
    b=position()
    def worker(job):
        reference=job!='candidate'
        exe=ref if reference else trial
        with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()),timeout=300) as eng:
            meta=configure(eng,reference)
            if reference:
                require(meta==load(HERE/'verified.json')['reference'])
                return search(eng,b,LIMIT,job if job!='free' else None)
            return [search(eng,b,n) for n in BUDGETS]
    jobs=['candidate','free','Ra4','Rb6']
    with ThreadPoolExecutor(max_workers=2) as pool:
        records=dict(zip(jobs,pool.map(worker,jobs),strict=True))
    return dict(fen=b.fen(),source=digest(HERE/'round.json'),engines=hashes,**records)


def audit(data):
    b=position()
    require(data['fen']==b.fen() and data['source']==digest(HERE/'round.json'))
    require(data['engines']==load(HERE/'lock.json')['engines'][1:3])
    for r,n in zip(data['candidate'],BUDGETS,strict=True):
        check(b,r,n)
        require(r['used']<=n)
    for k in ['free','Ra4','Rb6']:
        check(b,data[k],LIMIT)
        require(k=='free' or data[k]['choice']==k)
    return dict(candidate=[r['choice'] for r in data['candidate']],
                best=data['free']['choice'],Ra4=data['Ra4']['score'],Rb6=data['Rb6']['score'])


if __name__=='__main__':
    if sys.argv[1:]==['--audit']:
        print(json.dumps(audit(load(HERE/'turning.json'))))
    else:
        result=run(*map(Path,sys.argv[1:]))
        audit(result)
        print(json.dumps(result,indent=2))
