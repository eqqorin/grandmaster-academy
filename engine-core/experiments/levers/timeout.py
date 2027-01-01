"""Study every missed search without changing a recorded move or result."""
from pathlib import Path
import json
import subprocess as sp
import sys

import chess.engine
import chess.pgn

from branches_cf import require, HERE, digest
sys.path.insert(0,str(HERE.parent/'escapes'))
from fallback import request
from diverge import check, configure, search, load

BUDGETS=(12000,150000,600000)
LIMIT=240000


def positions():
    stats=load(HERE/'matches.json')['levers-external']
    expected=stats['candidate_depth_zero']
    source=HERE/'levers-external.pgn'
    log=HERE/'levers-external.jsonl'
    require(digest(source)==stats['pgn_sha256'] and digest(log)==stats['log_sha256'])
    rows=[]
    with source.open() as f:
        for pair in list(map(json.loads,log.read_text().splitlines()))[1:-1]:
            for game in pair['games']:
                g=chess.pgn.read_game(f)
                require(not g.errors and int(g.headers['Round'])==pair['index']+1)
                b=g.board()
                for ply,m in enumerate(g.mainline_moves(),1):
                    j=ply-17
                    if j>=0 and ((j%2)^game['white'])==0:
                        nodes,depth=game['search'][j]
                        if nodes==0 or depth==0:
                            record=dict(round=pair['index']+1,ply=ply,nodes=nodes,depth=depth,
                                        elapsed_ms=game['elapsed_ms'][0][j//2])
                            rows.append(record)
                            yield b.copy(),dict(**record,fen=b.fen(),played=b.san(m))
                    b.push(m)
    require(rows==expected)


def choices(old,trial,moves,free,item):
    return sorted({old,trial,item['played'],free['choice'],*(v['choice'] for v in moves)})


def collect(budget,engine,ref):
    require([digest(engine),digest(ref)]==load(HERE/'screen.json')['engines'][1:3])
    cases=list(positions())
    text=''.join(request(b)+'\n' for b,_ in cases)
    output=sp.check_output([budget],input=text,text=True).splitlines()
    rows=[]
    with chess.engine.SimpleEngine.popen_uci(str(engine.resolve()),timeout=120) as trial, \
            chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=120) as sf:
        configure(trial)
        require(configure(sf,True)==load(HERE/'verified.json')['reference'])
        for (b,item),answer in zip(cases,output,strict=True):
            before,after=[b.san(b.parse_uci(m)) for m in answer.split()]
            moves=[search(trial,b,n) for n in BUDGETS]
            free=search(sf,b,LIMIT)
            tests=[search(sf,b,LIMIT,m) for m in choices(before,after,moves,free,item)]
            rows.append(dict(item=item,first=before,expired=after,trial=moves,free=free,lines=tests))
    return dict(manifest=digest(HERE/'matches.json'),budget=digest(budget),
                engine=digest(engine),reference=digest(ref),rows=rows)


def audit(data):
    require(data['manifest']==digest(HERE/'matches.json'))
    require([data['engine'],data['reference']]==load(HERE/'screen.json')['engines'][1:3])
    events=[]
    for (b,item),r in zip(positions(),data['rows'],strict=True):
        require(r['item']==item)
        check(b,r['free'],LIMIT)
        for v,n in zip(r['trial'],BUDGETS,strict=True):
            check(b,v,n)
            require(v['used']<=n)
        require([v['choice'] for v in r['lines']]==choices(r['first'],r['expired'],r['trial'],r['free'],item))
        for v in r['lines']:
            check(b,v,LIMIT)
        events.append(dict(**item,original=r['first'],expired=r['expired'],
            reproduced=item['played']==r['expired'],moves=[v['choice'] for v in r['trial']],
            reference=r['free']['choice'],scores={v['choice']:v['score'] for v in r['lines']}))
    return events


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        result=audit(load(HERE/'expired.json'))
    else:
        result=collect(*map(Path,sys.argv[1:]))
        audit(result)
    print(json.dumps(result,indent=2))
