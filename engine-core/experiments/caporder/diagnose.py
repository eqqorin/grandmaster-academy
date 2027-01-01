"""Diagnose large adjacent-turn changes without dropping failed tests."""
from pathlib import Path
from contextlib import ExitStack
import sys,json,chess.engine
HERE=Path(__file__).resolve().parent
LAST=HERE.parent/'lantern'
sys.path.insert(0,str(LAST))
from chances import study,games,load,digest,require,check,configure,search
LIMIT=2400000
FAST=1200000


def cases():
    raw=load(LAST/'chances.json')
    require(study(LAST,raw=raw)[1]==load(LAST/'peaks.json'))
    logs=list(map(json.loads,(LAST/'lantern-external.jsonl').read_text().splitlines()))
    rows=[g for row in logs[1:-1] for g in row['games']]
    for (desc,turns),row,scan in zip(games(LAST),rows,raw['scan'],strict=True):
        for i,(a,c) in enumerate(zip(scan['probes'],scan['probes'][1:])):
            if a['score'] < -75 or a['score']-c['score'] < 100:
                continue
            b,played=turns[i]
            n,d=row['search'][b.ply()-16]
            require(n>0 and d>0 and b.san(b.parse_uci(row['moves'].split()[b.ply()-16]))==played)
            yield b,dict(**desc,ply=b.ply()+1,fen=b.fen(),played=played,scan=a['choice'],
                         before=a['score'],later=c['score'],nodes=n,depth=d)
            break


def diagnose(files=None,raw=None):
    ids=load(HERE/'lock.json')['engines']
    new=digest(files[-1]) if files else load(HERE/'build.json')['native']
    engines=[ids[2],ids[0],ids[1],new]
    require(len(set(engines))==4)
    out=dict(plan=digest(HERE/'INTERIOR.md'),archive=digest(LAST/'chances.json'),
             source=digest(HERE/'interior.rs'),patch=digest(HERE/'interior.py'),
             engines=engines,positions=[])
    summary=[]
    with ExitStack() as stack:
        if files:
            require(list(map(digest,files))==engines)
            sf,*players=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=240))
                         for p in files]
            require(configure(sf,True)==load(LAST/'verified.json')['reference'])
            for p in players:configure(p)
        for j,(b,desc) in enumerate(cases()):
            limits=[desc['nodes'],600000]
            if files:
                moves=[[search(p,b,n) for p in players] for n in limits]
                ref=search(sf,b,LIMIT)
            else:
                row=raw['positions'][j]
                moves,ref=row['moves'],row['reference']
            check(b,ref,LIMIT)
            for n,group in zip(limits,moves,strict=True):
                require(len(group)==3)
                for r in group:
                    check(b,r,n)
                    require(0<r['used']<=n)
            played=desc['played']
            options=[[r['choice'] for r in group] for group in moves]
            labels=sorted({played,desc['scan'],ref['choice']}|{m for item in options for m in item})
            depths=[FAST,LIMIT] if any(len(set(group))>1 for group in options) else [FAST]
            probes=[]
            estimates=[]
            for k,amount in enumerate(depths):
                forced=([search(sf,b,amount,m) for m in labels] if files else row['forced'][k])
                for m,r in zip(labels,forced,strict=True):
                    require(r['choice']==m)
                    check(b,r,amount)
                probes.append(forced)
                cp={r['choice']:r['score'] for r in forced}
                estimates.append(dict(nodes=amount,scores=cp,
                                     swing=cp[ref['choice']]-cp[played],
                                     delta=[[cp[v]-cp[item[0]] for v in item[1:]] for item in options]))
            out['positions'].append(dict(**desc,moves=moves,reference=ref,forced=probes))
            summary.append(dict(**desc,best=ref['choice'],score=ref['score'],choices=options,
                                depths=[[r['depth'] for r in group] for group in moves],estimates=estimates))
            if files:print(j+1,desc['round'],desc['color'],file=sys.stderr,flush=True)
    require(len(summary)==5)
    if not files:require(out==raw)
    return out,summary


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        data=load(HERE/'observations.json')
        notes=diagnose(raw=data)[1]
        sys.path.insert(0,str(HERE.parent/'rim'))
        import budget
        budget.HERE=HERE
        result=dict(cases=notes,bank=budget.bank(data['engines'][-1]))
    else:
        result=diagnose(files=list(map(Path,sys.argv[1:])))[0]
    print(json.dumps(result,indent=2))
