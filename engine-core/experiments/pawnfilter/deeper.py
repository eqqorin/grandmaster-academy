"""Revisit the first missed promotion defense per stratum at two larger budgets."""
import sys
import json
from pathlib import Path
import chess.syzygy
from build import HERE,load,require,digest
from promotion import keys,diagram
from speed import check,Engine

LIMITS=(120000,600000)


def missed():
    seen=set()
    reference=load(HERE/'keys.json')
    data=load(HERE/'pilot.json')
    require(data['keys']==digest(HERE/'keys.json'))
    for key,line in zip(reference['keys'],data['defenses'],strict=True):
        row=bytes.fromhex(key)
        group=keys.group(row)
        b,best,score=diagram(row)
        if group not in seen and line[-1].split()[0]!=best.uci():
            seen.add(group)
            yield dict(key=key,group=group,fen=b.fen(),solution=best.uci(),score=score,original=line)


def outcome(tb,b,m):
    b.push(m)
    value=-tb.probe_wdl(b)
    b.pop()
    return value


def verify(tb,rec):
    b,best,score=diagram(bytes.fromhex(rec['key']))
    values={m.uci():outcome(tb,b,m) for m in list(b.legal_moves)}
    require(tb.probe_wdl(b)==max(values.values())==score)
    require([m for m,v in values.items() if v==score]==[best.uci()])
    for limit,line in zip((12000,*LIMITS),[rec['original'],*rec['retry']],strict=True):
        check(b,line)
        require(0<line[0]<=limit and line[1]>0)
    return [values[line[-1].split()[0]] for line in [rec['original'],*rec['retry']]]


def run(tables,exe):
    meta=load(HERE/'pilot.json')
    require(digest(exe)==meta['engine'])
    rows=list(missed())
    with chess.syzygy.open_tablebase(str(tables)) as tb, Engine(exe) as e:
        for r in rows:
            b=chess.Board(r['fen'])
            r['retry']=[]
            for n in LIMITS:
                e.reset()
                r['retry'].append(e.go(b,f'nodes {n}')[0])
            r['wdl']=verify(tb,r)
    return dict(engine=meta['engine'],pilot=digest(HERE/'pilot.json'),budgets=[12000,*LIMITS],
                solved=[sum(r['wdl'][i]==r['score'] for r in rows) for i in range(3)],cases=rows)


def audit(tables):
    data=load(HERE/'deeper.json')
    require(data['pilot']==digest(HERE/'pilot.json') and data['budgets']==[12000,*LIMITS])
    require(data['engine']==load(HERE/'pilot.json')['engine'])
    rows=data['cases']
    with chess.syzygy.open_tablebase(str(tables)) as tb:
        for ref,r in zip(missed(),rows,strict=True):
            require({k:r[k] for k in ref}==ref and r['wdl']==verify(tb,r))
    require(data['solved']==[sum(r['wdl'][i]==r['score'] for r in rows) for i in range(3)])


if __name__=='__main__':
    folder=Path(sys.argv[1])
    if sys.argv[2]=='--audit':
        audit(folder)
    else:
        print(json.dumps(run(folder,Path(sys.argv[2])),indent=2))
