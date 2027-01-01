"""Use only the frozen position split, preserving reversible histories."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys
import chess.engine
from sample import HERE, board, group, candidate
from reference import root, configure, digest, result, compare, STOCKFISH
from assess import grade


def read(name):
    return json.loads((HERE/(name+'.json')).read_text())


def write(name,row):
    (HERE/(name+'.json')).write_text(json.dumps(row,separators=(',',':'))+'\n')


def decide(paths,mode):
    inputs=read('positions')
    hashes=list(map(digest,paths))
    if len(inputs)!=224 or len(set(hashes))!=2:
        raise ValueError('Invalid comparison')
    with ExitStack() as stack:
        engines=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p),timeout=120)) for p in paths]
        for e in engines:
            configure(e)
        def step(b,n,i):
            a,c = [result(engines[j],b,n) for j in (i%2,1-i%2)]
            if i%2:
                a,c=c,a
            return dict(index=i, nodes=n, default=a, trial=c)
        if mode=='target':
            cases=[]
            for b in (root(),root().mirror()):
                rows=[]
                for i,n in enumerate([1000,2000,5000,10000,20000,30000,50000,75000,89792,100000,
                                      125000,150000,200000,300000,500000,1000000]):
                    r=step(b,n,i)
                    rows.append(r)
                    print(b.turn,n,r['default']['san'],r['trial']['san'],r['trial']['depth'],flush=True)
                cases.append(dict(fen=b.fen(), moves=' '.join(m.uci() for m in b.move_stack),steps=rows))
            write(mode,dict(sha256=hashes,cases=cases))
        else:
            budget=20000
            out=[]
            for i,r in enumerate(inputs[:192]):
                b=board(r)
                if r['group']!=group(b):
                    raise ValueError('Invalid group')
                row=step(b,budget,i)
                out.append(row)
                if row['trial']['move']!=row['default']['move']:
                    print(i,r['group'],row['default']['san'],row['trial']['san'],flush=True)
            print('results changed',sum(r['default']!=r['trial'] for r in out),flush=True)
            write(mode,dict(sha256=hashes,nodes=budget,records=out))


def score(binary):
    if digest(binary)!=STOCKFISH:
        raise ValueError('Reference changed')
    inputs=read('positions')
    report=read('independent')
    scores=[]
    with chess.engine.SimpleEngine.popen_uci(str(binary),timeout=120) as sf:
        settings=configure(sf,True)
        for r in report['records']:
            if r['trial']['move']==r['default']['move']:
                continue
            i=r['index']
            v=grade(sf,board(inputs[i]),r,300000)
            scores.append(dict(index=i,reference=v))
            print(i,v['delta'],flush=True)
        for r in scores:
            i=r['index']
            r['deeper']=grade(sf,board(inputs[i]),report['records'][i],1000000)
            print('deep',i,r['deeper']['delta'],flush=True)
    write('grades',dict(sha256=report['sha256']+[STOCKFISH],settings=settings,
                        nodes=300000,recheck=1000000,records=scores))


if __name__=='__main__':
    action=sys.argv[1]
    paths=[Path(p).resolve() for p in sys.argv[2:]]
    if action=='puzzles':
        data=compare(paths,10000,selector=lambda b:group(b) is not None,subset='cover')
        print(data)
        if data['other']['count']+data['cover']['count']!=1279 or data['other']['signatures_changed']:
            raise ValueError('Isolation or sample failure')
        write(action,data)
    elif action in ('target','independent'):
        decide(paths,action)
    elif action=='grades':
        score(paths[0])
    else:
        raise ValueError(action)
