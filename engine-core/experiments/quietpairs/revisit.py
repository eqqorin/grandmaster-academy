"""Check every 100 cp early flag or persistent gap with ten times the reference budget."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import json,sys,runpy
import chess.engine
from examples import HERE,load,digest,require

study=runpy.run_path(str(HERE/'early.py'))
check,configure,search=(study[k] for k in ('check','configure','search'))
LIMIT=2400000


def cases():
    initial=load(HERE/'early.json')
    table=study['audit'](initial)
    require(table==load(HERE/'slips.json'))
    log=HERE/'quietpairs-external.jsonl'
    require(digest(log)==load(HERE/'matches.json')['quietpairs-external']['log_sha256'])
    pairs=list(map(json.loads,log.read_text().splitlines()))[1:-1]
    for (g,seq),r,row in zip(study['positions'](),table['rows'],initial['rows'],strict=True):
        if max(r['confirmed_gap'],r['confirmed_gap']-r['deltas'][-1])<100:
            continue
        b,m=next((b,m) for b,m in seq if b.ply()+1==r['ply'])
        require(b.fen()==r['fen'] and m==r['played'])
        index=g['game']-1
        p=pairs[index//2]
        game=p['games'][index%2]
        j=r['ply']-17
        require(p['index']+1==r['round'] and game['white']==j%2)
        require(game['moves'].split()[j]==b.parse_san(m).uci())
        nodes,depth=game['search'][j]
        require(nodes>0 and depth>0)
        deep=row['deep'][-1]
        check(b,deep,LIMIT)
        yield b,dict(game=g['game'],rd=g['round'],ply=r['ply'],played=m,fen=b.fen(),
                     nodes=nodes,depth=depth,ms=game['elapsed_ms'][0][j//2],initial=r['confirmed_gap'],
                     options=sorted(r['scores']),deep=deep['choice'])


def choices(item,old,free):
    return sorted({*item['options'],old['choice'],free['choice']})


def run(parent,ref):
    hashes=load(HERE/'screen.json')['engines']
    require([digest(parent),digest(ref)]==[hashes[3],hashes[2]])
    items=list(cases())
    def worker(i):
        results=[]
        with chess.engine.SimpleEngine.popen_uci(str(parent.resolve()),timeout=180) as cf, \
                chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=180) as sf:
            configure(cf)
            require(configure(sf,True)==load(HERE/'verified.json')['reference'])
            for b,item in items[i::4]:
                old=search(cf,b,LIMIT)
                free=search(sf,b,LIMIT)
                lines=[search(sf,b,LIMIT,m) for m in choices(item,old,free)]
                results.append(dict(item=item,old=old,free=free,lines=lines))
                print(item['game'],file=sys.stderr,flush=True)
        return results
    with ThreadPoolExecutor(max_workers=4) as pool:
        rows=[r for block in pool.map(worker,range(4)) for r in block]
    return dict(inputs=digest(HERE/'early.json'),engines=hashes[1:4],
                rows=sorted(rows,key=lambda r:r['item']['game']))


def audit(data):
    require(data['inputs']==digest(HERE/'early.json') and
            data['engines']==load(HERE/'screen.json')['engines'][1:4])
    out=[]
    for (b,item),r in zip(cases(),data['rows'],strict=True):
        require(item==r['item'] and r['old']['used']<=LIMIT)
        for line in (r['old'],r['free']):
            check(b,line,LIMIT)
        scores={}
        for move,line in zip(choices(item,r['old'],r['free']),r['lines'],strict=True):
            check(b,line,LIMIT)
            require(move==line['choice'])
            scores[move]=line['score']
        ref=r['free']['choice']
        previous=r['old']['choice']
        gap=lambda m:scores[ref]-scores[m]
        out.append(dict(**item,old=previous,reference=ref,scores=scores,actual_gap=gap(item['played']),
                        deep_gap=gap(item['deep']),old_gap=gap(previous)))
    return dict(budget=LIMIT,actual_large=sum(v['actual_gap']>=100 for v in out),
                trial_large=sum(v['deep_gap']>=100 for v in out),
                parent_large=sum(v['old_gap']>=100 for v in out),rows=out)


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(audit(load(HERE/'revisit.json')),indent=2))
    else:
        records=run(*map(Path,sys.argv[1:]))
        audit(records)
        print(json.dumps(records,indent=2))
