"""Where do the two engines disagree along the archived 2.4M node variations?"""
from pathlib import Path
import json
import sys
import chess.engine
from branches_cf import HERE, OLD, digest, load, configure, check, search, positions, PARENT, require

LIMIT = 150000


def steps():
    for (b, meta), game in zip(positions(), load(OLD/'large.json')['rows'],strict=True):
        if meta['game'] not in (19,21):
            continue
        for line in game['lines']:
            check(b,line,2400000)
            p = b.copy()
            for token in line['pv'].split():
                if token.endswith('.'):
                    continue
                move=token.rsplit('...',1)[-1]
                p.push_san(move)
                yield p.copy(),dict(game=meta['game'],first=line['choice'],last=move,
                                    ply=p.ply(),fen=p.fen(),sign=1 if b.turn==p.turn else -1)


def run(exe, ref):
    require(digest(exe)==PARENT and digest(ref)==load(OLD/'verified.json')['sha256'])
    rows=[]
    with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()),timeout=120) as cf, \
            chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=120) as sf:
        configure(cf)
        require(configure(sf,True)==load(OLD/'verified.json')['reference'])
        for b, meta in steps():
            rows.append(dict(**meta,trial=search(cf,b,LIMIT),reference=search(sf,b,LIMIT)))
    return dict(engine=PARENT, reference=digest(ref), source=digest(OLD/'large.json'), rows=rows)


def audit(d):
    require(d['engine']==PARENT and d['source']==digest(OLD/'large.json'))
    require(d['reference']==load(OLD/'verified.json')['sha256'])
    out={}
    for (b,m),r in zip(steps(), d['rows'], strict=True):
        require(all(r[k]==x for k,x in m.items()))
        for t in ('trial','reference'):
            check(b,r[t],LIMIT)
        require(r['trial']['used']<=LIMIT)
        out.setdefault(str(m['game'])+' '+m['first'],[]).append(
            [m['last'],*[r[k]['score']*m['sign'] for k in ('trial','reference')],
             r['trial']['choice'],r['reference']['choice']])
    return out


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(audit(load(Path(sys.argv[2]))),indent=2))
    else:
        data=run(*map(Path,sys.argv[1:]))
        audit(data)
        print(json.dumps(data,indent=2))
