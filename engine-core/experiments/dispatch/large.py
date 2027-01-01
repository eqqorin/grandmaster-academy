"""Verify the seven large early gaps and any persistent gaps under a larger node budget."""
from pathlib import Path
import json
import sys
import chess.engine

from early import HERE, audit, load, digest, require, search, check, positions, configure

LIMIT=2400000


def cases():
    rows=audit(load(HERE/'early.json'))['rows']
    saved=(HERE/'dispatch-external.jsonl').read_text().splitlines()
    for (g,line),r in zip(positions(),rows,strict=True):
        if max(r['confirmed_gap'],r['confirmed_gap']-r['deltas'][-1])<100:
            continue
        b,move=next((b,m) for b,m in line if b.ply()+1==r['ply'])
        require(b.fen()==r['fen'] and r['played']==move)
        info=json.loads(saved[r['round']])['games'][(g['game']-1)%2]
        i=r['ply']-17
        require(info['white']==(i%2) and info['moves'].split()[i]==b.parse_san(move).uci())
        n,d=info['search'][i]
        yield b,r,dict(nodes=n,depth=d,elapsed=info['elapsed_ms'][0][i//2])


def options(r,trial,free):
    return sorted({*r['scores'],*(x['choice'] for x in trial),free['choice']})


def collect(guard,ref):
    require(digest(ref)==load(HERE/'verified.json')['sha256'])
    out=[]
    with chess.engine.SimpleEngine.popen_uci(str(guard.resolve()),timeout=120) as cf, \
            chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=120) as sf:
        configure(cf)
        require(configure(sf,True)==load(HERE/'verified.json')['reference'])
        for b,r,info in cases():
            require(info['nodes']>0)
            free=search(sf,b,LIMIT)
            probes=[search(cf,b,n) for n in (info['nodes'],LIMIT)]
            checks=[search(sf,b,LIMIT,m) for m in options(r,probes,free)]
            out.append(dict(game=r['game'],free=free,probes=probes,lines=checks))
    return dict(guard=digest(guard),reference=digest(ref),source=digest(HERE/'early.json'),rows=out)


def verify(data):
    require(data['guard']==load(HERE/'guard-bench.json')['engine'])
    require(data['source']==digest(HERE/'early.json'))
    require(data['reference']==load(HERE/'verified.json')['sha256'])
    out=[]
    for (b,r,info),v in zip(cases(),data['rows'],strict=True):
        require(v['game']==r['game'])
        check(b,v['free'],LIMIT)
        for p,n in zip(v['probes'],(info['nodes'],LIMIT),strict=True):
            check(b,p,n)
            require(p['used']<=n)
        require(options(r,v['probes'],v['free'])==[x['choice'] for x in v['lines']])
        for x in v['lines']:
            check(b,x,LIMIT)
        scores={x['choice']:x['score'] for x in v['lines']}
        same,deep=[x['choice'] for x in v['probes']]
        preferred=v['free']['choice']
        out.append(dict(game=r['game'],round=r['round'],ply=r['ply'],**info,
                        actual=r['played'],guard_equal_limit=same,guard_deep=deep,reference=preferred,
                        gap=scores[preferred]-scores[r['played']],residual=scores[preferred]-scores[deep],
                        scores=scores))
    return out


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        result=verify(load(HERE/'large.json'))
    else:
        result=collect(*map(Path,sys.argv[1:]))
    print(json.dumps(result,indent=2))
