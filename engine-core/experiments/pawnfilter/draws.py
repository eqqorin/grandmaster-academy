"""Compare original choices with a four-man static draw oracle. No games."""
from collections import Counter,defaultdict
from pathlib import Path
import os
import sys
import json
import chess.syzygy
from build import HERE,load,digest,require
from promotion import diagram,keys
from speed import Engine,check

SOURCES=('pilot.json','keys.json','deeper.json','rooks.json','DRAW.md','draw.rs',
         'draws.py','oracle.py','oracle.sh')


def jobs():
    keysfile=load(HERE/'keys.json')
    candidate=load(HERE/'pilot.json')
    require(candidate['keys']==digest(HERE/'keys.json'))
    for k,line in zip(keysfile['keys'],candidate['defenses'],strict=True):
        if bytes.fromhex(k)[0]==3:
            yield k,12000,line
    for row in load(HERE/'deeper.json')['cases']:
        if bytes.fromhex(row['key'])[0]==3:
            for n,line in zip((120000,600000),row['retry'],strict=True):
                yield row['key'],n,line
    for row in load(HERE/'rooks.json')['cases']:
        require(bytes.fromhex(row['key'])[0]==3)
        for n,line in zip((2400000,8000000),row['lines'][1:],strict=True):
            yield row['key'],n,line


def run(work):
    target=work/'oracle'
    exe=target/'target/release/uci'
    history=work/'history/trial'
    require(digest(history/'target/release/uci')==load(HERE/'pilot.json')['engine'])
    require(digest(target/'src/search/draw.rs')==digest(HERE/'draw.rs'))
    require(digest(exe)!=digest(history/'target/release/uci'))
    rows=[]
    with Engine(exe) as e:
        for k,n,_ in jobs():
            board=diagram(bytes.fromhex(k))[0]
            e.reset()
            line,_=e.go(board,f'nodes {n}')
            rows.append([k,n,line])
    return dict(engine=digest(exe),search=digest(target/'src/search.rs'),
                sources={k:digest(HERE/k) for k in SOURCES},
                bridge=digest(work/'promotion/src/reprobe.c'),rows=rows)


def stats(tb,entry,actual):
    k,n,original=entry
    key,budget,retry=actual
    require(k==key and n==budget)
    board,best,goal=diagram(bytes.fromhex(k))
    require(tb.probe_wdl(board)==goal)
    values=[]
    changed=[]
    for line in (original,retry):
        check(board,line)
        require(0<line[0]<=n and line[1]>0)
        move=board.parse_uci(line[-1].split()[0])
        san=board.san(move)
        board.push(move)
        value=-tb.probe_wdl(board)
        board.pop()
        require(value<=goal and (value==goal)==(move==best))
        values.append(value)
        changed.append(san)
    a,b=values
    counts=Counter(rows=1,base=int(a==goal),probe=int(b==goal),
                   gains=int(a<goal and b==goal),losses=int(a==goal and b<goal),
                   changed=int(changed[0]!=changed[1]))
    case=dict(key=k,budget=n,best=board.san(best),wdl=goal,played=changed,outcomes=values)
    return counts,case


def audit(data):
    require(data['sources']=={k:digest(HERE/k) for k in SOURCES})
    require(data['engine']!=load(HERE/'pilot.json')['engine'])
    totals=defaultdict(Counter)
    changes=[]
    classes=defaultdict(Counter)
    with chess.syzygy.open_tablebase(os.environ['SYZYGY_DIR']) as tb:
        for job,row in zip(jobs(),data['rows'],strict=True):
            counts,case=stats(tb,job,row)
            k,n,_=job
            totals[n].update(counts)
            if n==12000:
                classes[keys.group(bytes.fromhex(k))].update(counts)
            if counts['changed'] or n>12000:
                changes.append(case)
    require(totals[12000]['rows']==768)
    return dict(budgets=dict(totals),classes=dict(classes),review=changes)


if __name__=='__main__':
    if sys.argv[1:] == ['--audit']:
        print(json.dumps(audit(load(HERE/'draws.json')),indent=2))
    else:
        data=run(Path(sys.argv[1]))
        audit(data)
        print(json.dumps(data,separators=(',',':')))
